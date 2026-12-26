'use strict';
// R4 source review proposal. Pin the complete new files *as well as* the
// predecessor. No matching on fragments, no unpinned optional backend files.
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const entry='supabase/functions/beagu-level-api/index.ts';
const pins=new Map([
 [entry,'1ae4c44335e578e137644c60030f20a6b1472d5a80992240bcee80304053f8e0'],
 ['supabase/functions/_shared/reviewed-domain26.mjs','a695dcd343d15781b339b978f4fcfa74b2f4c2d0475ba0f227485294d5a1a295'],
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
  "  }\n"],
 // v2.02.28m 로컬 배치 12차: beagu-level-api 에 issue_lv0 액션(설문·로그인 없이 Lv.0 회원번호 즉시 발급)을 더했다.
 ["  // Optional celebration claim runs only after the client has verified and stored its session.\n",
  "  // v2.02.28m: Lv.0 회원번호 즉시 발급(회원번호 생성기). 설문·로그인 없이 새 토큰과 30일 Lv.0 세션을 만든다.\n  // Only the SHA-256 hash of the fresh session token leaves the Edge; the raw token is returned to the client once.\n  // Rate limit and retry idempotency live in public.beagu_member_issue_lv0_v1 (20261227100100 migration).\n  if(body.action==='issue_lv0'){\n   if(Object.keys(body).some(k=>k!=='action'))return send({error:'INVALID_REQUEST'},400,origin);\n   const session=token();\n   const {data,error}=await admin.rpc('beagu_member_issue_lv0_v1',{p_token_hash:await hash(session)});\n   if(error||!data)return send({error:'MEMBER_ISSUE_UNAVAILABLE'},503,origin);\n   if(data.error)return send({error:data.error},data.error==='RATE_LIMITED'?429:data.error==='INVALID_REQUEST'?400:403,origin);\n   if(data.available!==true||data.level!==0||typeof data.memberId!=='string'||!/^[0-9a-f-]{36}$/i.test(data.memberId)||\n      typeof data.member_number!=='string'||!/^[A-HJ-NP-Z2-9]{10}$/.test(data.member_number)||typeof data.expires_at!=='string')\n    return send({error:'MEMBER_ISSUE_UNAVAILABLE'},503,origin);\n   return send({token:session,member_number:data.member_number,memberId:data.memberId,level:0,accountLevel:0,authKind:'personal',expires_at:data.expires_at},200,origin);\n  }\n"]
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
 assert.equal(current.split('\n').length-previous.split('\n').length,6+14);
 assert.ok(current===expected,'#857 plus exactly the six R4 lines, in position');
 assert.ok(prior===previous,'reversing only R4 restores the entire #857 server');
 return {prior,paths:[...pins.keys()]};
}
module.exports={verify};
