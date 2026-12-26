'use strict';
// R4 source review proposal. Pin the complete new files *as well as* the
// predecessor. No matching on fragments, no unpinned optional backend files.
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const entry='supabase/functions/beagu-level-api/index.ts';
const pins=new Map([
 [entry,'161353ab7f1747ff3c2c858920f67c43e9dcb92fb5655ccdba6bc99288d8de29'],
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
,
 // v2.02.28n 로컬 배치 13차: beagu-level-api 에 사이트 입장 초대(site_invite·site_visit) 액션을 더했다.
 ["  // Optional celebration claim runs only after the client has verified and stored its session.\n",
  "  // v2.02.28n 로컬 배치 13차: 사이트 입장 초대 코드(site_invite) — Lv.1 이상 개인 회원 1인 1코드(10자리) 발급/반환.\n  if(body.action==='site_invite'){\n   if(Object.keys(body).some(k=>k!=='action'))return send({error:'INVALID_REQUEST'},400,origin);\n   const cur=await check(req);\n   if(!cur)return send({error:'AUTH_REQUIRED'},401,origin);\n   const mid=(cur as any).member_id||null;\n   if(!mid)return send({error:'MEMBER_REQUIRED'},403,origin);\n   const {data,error}=await admin.rpc('beagu_site_invite_v1',{p_member_id:mid});\n   if(error||!data)return send({error:'SITE_INVITE_UNAVAILABLE'},503,origin);\n   if(data.ok===false){const reason=String(data.error||'SITE_INVITE_UNAVAILABLE');return send(data,reason==='AUTH_REQUIRED'?401:reason==='LV1_REQUIRED'?403:400,origin);}\n   if(typeof data.code!=='string'||!/^[A-HJ-NP-Z2-9]{10}$/.test(data.code))return send({error:'SITE_INVITE_UNAVAILABLE'},503,origin);\n   return send(data,200,origin);\n  }\n  // v2.02.28n 로컬 배치 13차: 사이트 입장 초대 첫 방문(site_visit) — 방문자 1명당 1회 +10 배구공(SITE_INVITE) 멱등 적립.\n  if(body.action==='site_visit'){\n   if(Object.keys(body).some(k=>k!=='action'&&k!=='code'&&k!=='visitor'))return send({error:'INVALID_REQUEST'},400,origin);\n   const code=typeof body.code==='string'?body.code.trim().toUpperCase():'';\n   const visitor=typeof body.visitor==='string'?body.visitor.trim():'';\n   if(!/^[A-HJ-NP-Z2-9]{10}$/.test(code))return send({error:'INVALID_CODE'},400,origin);\n   if(!/^[a-f0-9]{64}$/.test(visitor))return send({error:'INVALID_VISITOR'},400,origin);\n   let visitorMemberId:string|null=null;\n   const raw=(req.headers.get('X-Beagu-Session')||'').trim();\n   if(/^[a-f0-9]{64}$/.test(raw)){try{const cur=await check(req);visitorMemberId=cur?(cur as any).member_id||null:null;}catch(_){visitorMemberId=null;}}\n   const {data,error}=await admin.rpc('beagu_site_invite_visit_v1',{p_code:code,p_visitor_hash:await hash(visitor),p_visitor_member_id:visitorMemberId});\n   if(error||!data)return send({error:'SITE_VISIT_UNAVAILABLE'},503,origin);\n   if(data.ok===false)return send(data,400,origin);\n   return send(data,200,origin);\n  }\n"]
];
function verify(read){
 const current=read(entry);
 for(const [path,pin] of pins){
  const actual=path===entry?current:read(path);
  assert.equal(createHash('sha256').update(actual).digest('hex'),pin,path+' R4 full source');
 }
 const previous=execFileSync('git',['show','feb2633176ed210158cf4a8859dd32dccbf3e520:'+entry],{encoding:'utf8'});
 let expected=previous,prior=current;
 // v2.02.28n 로컬 배치 13차: 같은 앵커(claim_level2_welcome 앞)에 추가가 둘 이상이라(issue_lv0·site_invite) 되돌리기는 역순으로 한다.
 for(const [anchor,addition] of additions){
  assert.equal(expected.split(anchor).length,2,'one insertion site on #857');
  expected=expected.replace(anchor,addition+anchor);
 }
 for(const [anchor,addition] of [...additions].reverse()){
  assert.equal(prior.split(addition+anchor).length,2,'one exact R4 insertion');
  prior=prior.replace(addition+anchor,anchor);
 }
 assert.equal(current.split('\n').length-previous.split('\n').length,6+14+28);
 assert.ok(current===expected,'#857 plus exactly the six R4 lines + issue_lv0 + site_invite, in position');
 assert.ok(prior===previous,'reversing only R4 restores the entire #857 server');
 return {prior,paths:[...pins.keys()]};
}
module.exports={verify};
