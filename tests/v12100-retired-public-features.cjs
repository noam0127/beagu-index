'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),{execFileSync}=require('node:child_process'),path=require('node:path'),vm=require('node:vm');
const read=p=>fs.readFileSync(p,'utf8');
const oldPages=['postit.html','teacher-class-diary.html','teacher-class-diary-entry.html','teacher-class-diary-play.html'];
for(const p of oldPages){const s=read(p);assert.match(s,/noindex,nofollow/);assert.match(s,/종료된 서비스/);assert.doesNotMatch(s,/<script\b|<form\b|<input\b|https?:\/\//i);assert.match(s,/href="\.\/index\.html"/);}
const kept=['index.html','search.html','search-lv1.html','search-lv2.html','statistics.html','school-report.html','levels.html','challenge.html','games.html','teacher-run.html','teacher-volleyball.html','admin.html','admin-updates.html'];
for(const p of kept){
 const s=read(p);
 assert.doesNotMatch(s,/<(?:script|link)\b[^>]*(?:src|href)\s*=\s*["'][^"']*(?:postit|class-diary|challenge-level3|challenge-member-auth|beagu-admin-members)[^"']*["']/i,p+' retired asset');
 assert.doesNotMatch(s,/<(?:a|form|input|button)\b[^>]*(?:id\s*=\s*["'](?:level3\w*|comparePostit|reportPostitLink|postit\w*|challengeMember\w*)|href\s*=\s*["'][^"']*(?:postit\.html|teacher-class-diary[^"']*\.html|#level3-))/i,p+' retired UI');
}
const auth=read('js/beagu-participation-auth-v2.js');
assert.doesNotMatch(auth,/href="challenge\.html#level3-account"|signInWithOAuth\s*\(|signUp\s*\(/);
assert.match(auth,/beagu:participation-authenticated/);
for(const p of ['js/beagu-participation-auth-v2.js','js/statistics-compare.js','js/beagu-level-state-v1.js'])new vm.Script(read(p));
assert.doesNotMatch(read('js/statistics-compare.js'),/elements\.postit|postitUrl/);
const admin=read('admin.html');assert.match(admin,/adminMemberManagement" hidden inert/);assert.doesNotMatch(admin,/id="adminMembersSearchForm"/);
assert.match(read('js/beagu-admin-updates-v1.js'),/supabaseClient\.auth/);
assert.match(read('js/beagu-admin-updates-v1.js'),/clean-release-validation\.yml/);
const archived=execFileSync('git',['-c','core.quotePath=false','ls-files'],{encoding:'utf8'}).trim().split('\n');
const selected=archived.filter(p=>/^(?:js|styles)\/(?:postit|class-diary)|^js\/challenge-(?:level3|member-auth)|^assets\/class-diary\/|^supabase\/functions\/(?:beagu-postit-api-v1|class-diary-[^/]+|beagu-admin-members-v1)\//.test(p));
assert.ok(selected.length>50,'retired source inventory missing');
const tar=execFileSync('git',['archive','--format=tar','HEAD'],{maxBuffer:120*1024*1024});
const exported=new Set(execFileSync('tar',['-tf','-'],{input:tar,encoding:'utf8',maxBuffer:10*1024*1024}).split('\n'));
for(const p of selected)assert.ok(!exported.has(p),'retired code exported: '+p);
for(const p of oldPages)assert.ok(exported.has(p),'safe legacy route missing: '+p);
for(const p of kept)assert.ok(exported.has(p),'active route missing: '+p);
console.log('PASS retired page/asset and member UI preflight',JSON.stringify({excluded:selected.length,closedPages:oldPages.length,checkedActivePages:kept.length}));
