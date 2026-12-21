'use strict';
// R4 source review proposal. Pin the complete new files *as well as* the
// predecessor. No matching on fragments, no unpinned optional backend files.
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const entry='supabase/functions/beagu-level-api/index.ts';
const pins=new Map([
 [entry,'0470b4bdc1e4576b3d42af8b293d944a6ce077dc13715901ea4d43733669eb04'],
 ['supabase/functions/_shared/reviewed-domain26.mjs','2a2c64bd0ee9f6edcb2982d053b2f64038a602c16cd2db9fc547059de495e86d'],
 ['scripts/domain50/owner/r4-member-delta.sql','5654bf6e38a371653b5dfcd4f65a4c7808c404a51aa766aad33f17e3a3e8e578']
]);
const additions=[
 ["import { releaseMetrics, legacyRows } from '../_shared/release-policy.mjs';\n",
  "import {readDomains26} from '../_shared/reviewed-domain26.mjs';\n"],
 ["  // An authorization revoked while the registered edition is in flight cannot\n",
  "  if(scope==='latest'&&body.domainFormula==='2026-DOMAIN-Q50-BURDEN-R4'&&presentedDigest&&finalRow&&\n"+
  "     (schoolQuestionResults2026.length>0||Number.isFinite(finalRow.percentile))){\n"+
  "   const domains26=await readDomains26(admin,id,level,presentedDigest).catch(()=>null);\n"+
  "   if(domains26)history.domains26=domains26;\n"+
  "  }\n"]
];
function verify(read){
 const current=read(entry);
 for(const [path,pin] of pins){
  const actual=path===entry?current:read(path);
  assert.equal(createHash('sha256').update(actual).digest('hex'),pin,path+' R4 full source');
 }
 const previous=execFileSync('git',['show','feb2633176ed210158cf4a8859dd32dccbf3e520:'+entry],{encoding:'utf8'});
 let expected=previous,prior=current;
 for(const [anchor,addition] of additions){
  assert.equal(expected.split(anchor).length,2,'one insertion site on #857');
  expected=expected.replace(anchor,addition+anchor);
  assert.equal(prior.split(addition+anchor).length,2,'one exact R4 insertion');
  prior=prior.replace(addition+anchor,anchor);
 }
 assert.equal(current.split('\n').length-previous.split('\n').length,6);
 assert.ok(current===expected,'#857 plus exactly the six R4 lines, in position');
 assert.ok(prior===previous,'reversing only R4 restores the entire #857 server');
 return {prior,paths:[...pins.keys()]};
}
module.exports={verify};
