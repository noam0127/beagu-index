'use strict';
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');

// Stage 1 is an explicit server change. Keep the historical unrelated-server
// prohibition and permit only these exact, isolation-tested candidate sources.
// The handler hash includes the reviewed issue_lv1 action (common-code
// Lv.1 issuance/promotion, migration 20261223010000_member_lv1_issue_v1).
const sources=new Map([
 ['supabase/migrations/20261215100730_member_stage1_v1.sql','d5bafd94061d852d76443e50ba5aef5c117489e17cf980af50a617ba4240e939'],
 ['supabase/migrations/20261223010000_member_lv1_issue_v1.sql','d791dda13fa396003cad7c43e677cd3978f8f21430c772b5d6df4d9c4482df87'],
 ['supabase/functions/_shared/member-stage1-handler.mjs','812fff7dd1438895313e45e22ef7db293c2968602fe2892e7a40231bc1771d07'],
 ['supabase/functions/beagu-member-v1/index.ts','9dbabc90d81014eb336db3d9771e2c0a66bb6de8ce9aacc6b75e9c149b091bbe'],
 ['supabase/functions/beagu-challenge-identity/index.ts','39b378eb68c8f0ceb7d1b9805706c8e6929a3e01e97e01cdd501f09e7f89bcf4']
]);
module.exports=function memberStage1Sources(read){
 for(const [path,hash] of sources){
  assert.equal(createHash('sha256').update(read(path).replace(/\r\n/g,'\n')).digest('hex'),hash,path+' exact stage-1 candidate source');
 }
 const sql=read('supabase/migrations/20261215100730_member_stage1_v1.sql');
 assert.doesNotMatch(sql,/\b(?:insert\s+into|update|delete\s+from)\s+(?:public\.)?beagu_level_|\b(?:insert\s+into|update|delete\s+from)\s+beagu_private\.challenge_/i);
 for(const table of ['members_v1','member_creation_receipts_v1'])assert.ok(sql.includes('alter table beagu_private.'+table+' enable row level security;'));
 for(const signature of ['beagu_member_legacy_v1(text,uuid,text)','beagu_member_v1(text,text,text,uuid,text,text)']){
  assert.ok(sql.includes('revoke all on function public.'+signature+' from public,anon,authenticated;'));
  assert.ok(sql.includes('grant execute on function public.'+signature+' to service_role;'));
 }
 const lv1Sql=read('supabase/migrations/20261223010000_member_lv1_issue_v1.sql').replace(/\s+/g,' ');
 for(const signature of ['beagu_member_issue_lv1_v1(text,text,text)','beagu_participation_auth_v2(text,text,text,text,boolean)','beagu_member_v1(text,text,text,uuid,text,text)']){
  assert.ok(lv1Sql.includes('revoke all on function public.'+signature+' from public,anon,authenticated;'),signature+' revoke');
  assert.ok(lv1Sql.includes('grant execute on function public.'+signature+' to service_role;'),signature+' grant');
 }
 const approved=new Set(sources.keys());
 assert.equal(approved.has('supabase/functions/beagu-level-api/index.ts'),false);
 assert.equal(approved.has('supabase/functions/unrelated/index.ts'),false);
 return approved;
};
