'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),{execFileSync,spawnSync}=require('node:child_process');
const read=p=>fs.readFileSync(p,'utf8');
const retired=['postit.html','teacher-class-diary.html','teacher-class-diary-entry.html','teacher-class-diary-play.html'];
for(const p of retired){
 const s=read(p);assert.match(s,/종료된 서비스입니다/);assert.match(s,/noindex,nofollow/);assert.doesNotMatch(s,/<script\b|<form\b|<iframe\b|fetch\s*\(|supabase/i);
}
const archive=execFileSync('bash',['-eo','pipefail','-c','git archive --format=tar HEAD | tar -tf -'],{encoding:'utf8',maxBuffer:16*1024*1024}).split('\n').filter(Boolean);
const forbidden=/^(?:assets\/class-diary(?:\/|$)|(?:js|styles)\/(?:postit|class-diary)[^/]*|js\/(?:challenge-level3-v1|challenge-member-auth-v1|beagu-admin-members-v1)\.js|styles\/(?:challenge-member-auth-v1|challenge-postit-unity-v1)\.css|supabase\/functions\/(?:beagu-postit-api-v1|beagu-admin-members-v1|class-diary-[^/]+)(?:\/|$))/i;
assert.deepEqual(archive.filter(p=>forbidden.test(p)),[],'retired executable/assets exported');
assert.deepEqual(archive.filter(p=>/^(?:data\/class-diary|supabase\/migrations\/[^/]*class_diar|scripts\/(?:test|build)-class-diary)/i.test(p)),[],'retired data, migrations or test scripts exported');
assert.deepEqual(execFileSync('git',['ls-files'],{encoding:'utf8'}).split('\n').filter(p=>/^js\/class-diary|^data\/class-diary|^supabase\/functions\/class-diary-|^supabase\/migrations\/[^/]*class_diar|^tests\/class-diary/i.test(p)),[],'retired diary runtime source outside archive');
const publicFiles=archive.filter(p=>/^(?:[^/]+\.html|js\/[^/]+\.(?:js|html)|go\/[^/]+\/index\.html)$/.test(p)&&!retired.includes(p));
const violations=[];
const schoolCommentSources=require('./helpers/release-contract.cjs').schoolCommentServerSources();
for(const p of publicFiles){
 let s=read(p);
 if(p==='school-report.html'&&schoolCommentSources.size){
  // Only the single reviewed controller injection may reuse the old endpoint.
  // The retired pages, account/OAuth entrypoints and other public references
  // still go through the unchanged forbidden-pattern and archive checks.
  const endpoint="SUPABASE_URL+'/functions/v1/beagu-postit-api-v1'";
  assert.equal(s.split(endpoint).length,2,'one school-comment endpoint only');
  assert.ok(s.includes("const schoolComments=window.BeaguSchoolComments?.create($('schoolCommentsPanel'),()=>({"));
  assert.ok(s.includes("}),"+endpoint+");"));
  s=s.replace(endpoint,'SCHOOL_COMMENT_TRANSPORT');
 }
 const patterns=[/teacher-diary|playground-diary|data-game=["']diary["']|학급일지/i,/(?:src|href)\s*=\s*["'][^"']*(?:js\/(?:postit|class-diary|challenge-level3-v1|challenge-member-auth-v1|beagu-admin-members-v1)|styles\/(?:postit|class-diary|challenge-member-auth-v1)|postit\.html|teacher-class-diary[^"']*\.html|challenge\.html#level3)[^"']*["']/i,/\bsignInWithOAuth\s*\(|\bsignUp\s*\(/,/\/functions\/v1\/(?:beagu-postit-api-v1|beagu-admin-members-v1|class-diary-[\w-]+)/i,/\bid=["'](?:comparePostit|reportPostitLink|level3-account|level3Form|beaguAccountEntry|postitSmsPhone|challengeMemberSmsPhone)["']/i];
 for(const pattern of patterns){const m=s.match(pattern);if(m)violations.push({path:p,match:m[0].slice(0,180)});}
}
assert.deepEqual(violations,[],'retired entry point or collection code survives');
for(const p of ['challenge.html','school-report.html','statistics.html','index.html','teacher-run.html','teacher-volleyball.html']){
 assert.match(read(p),/beagu-participation-auth-v2\.js/,'shared participation code lost '+p);
}
const admin=read('js/beagu-admin-updates-v1.js');
assert.match(admin,/register_direct/);assert.match(admin,/prod_direct_apply/);
assert.match(read('js/beagu-participation-auth-v2.js'),/beagu:participation-authenticated/);
console.log('PASS: retired page tombstones, public archive exclusion, no retired entrypoints or account collection, retained participation and admin release controls',publicFiles.length);

const vm=require('node:vm');
for(const p of ['school-link.html','result.html']){
 const s=read(p);assert.doesNotMatch(s,/fetch\s*\(|supabase|<form\b|<script[^>]*src=/i);
 const script=s.match(/<script>([\s\S]*?)<\/script>/)?.[1];assert.ok(script);
 for(const [query,expected] of [['?school_id=7003915&year=2026','/school-report.html?school_id=7003915&year=2026'],['?school=7003915','/school-report.html?school_id=7003915'],['?school_id=bad','/search.html']]){
  let dest;vm.runInNewContext(script,{URL,URLSearchParams,location:{search:query,href:'https://baeguindex.com/'+p+query,replace:v=>dest=v}});
  assert.equal(dest,'https://baeguindex.com'+expected);
 }
}
assert.doesNotMatch(read('admin-enroll.html'),/id="enrollRegisterForm"/);
assert.doesNotMatch(read('js/beagu-admin-enroll-v1.js'),/\bsignUp\s*\(/);
