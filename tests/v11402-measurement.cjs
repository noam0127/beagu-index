'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=p=>fs.readFileSync(p,'utf8');
const ctx={window:{},URL};vm.runInNewContext(read('js/beagu-measurement-v1.js'),ctx);
const c=ctx.window.BeaguMeasurement.classify;
for(const [referrer,href,expected] of [
 ['https://chatgpt.com/c/example','https://baeguindex.com/','chatgpt'],
 ['','https://baeguindex.com/?utm_source=chatgpt.com','chatgpt'],
 ['https://gemini.google.com/app','https://baeguindex.com/','gemini'],
 ['https://claude.ai/chat/x','https://baeguindex.com/','claude'],
 ['https://www.perplexity.ai/x','https://baeguindex.com/','perplexity'],
 ['https://copilot.microsoft.com/','https://baeguindex.com/','copilot'],
 ['https://chatgpt.com.evil.example/','https://baeguindex.com/','other'],
 ['https://baeguindex.com/about.html','https://baeguindex.com/?utm_source=chatgpt.com','internal'],
 ['https://claude.ai/','https://baeguindex.com/?utm_source=chatgpt.com','unknown'],
 ['','https://baeguindex.com/','direct'],
 ['','https://baeguindex.com/?utm_source=unknown','unknown']
])assert.equal(c({referrer,href}).source,expected);
for(const [ua,platform,touch,mobile,device,os] of [
 ['Mozilla iPhone','iPhone',1,true,'mobile','ios'],['Mozilla iPad','iPad',5,false,'tablet','ios'],['Mozilla Macintosh','MacIntel',5,false,'tablet','ios'],['Android Mobile','Linux',5,true,'mobile','android'],['Android','Linux',5,false,'tablet','android'],['Windows NT','Win32',0,false,'desktop','windows'],['Macintosh','MacIntel',0,false,'desktop','macos'],['CrOS','Linux',0,false,'desktop','chromeos'],['Linux','Linux',0,false,'desktop','linux'],['','','',false,'unknown','unknown']
]){const x=c({ua,platform,touch,mobile});assert.equal(x.device,device);assert.equal(x.os,os);assert.deepEqual(Object.keys(x).sort(),['channel','device','os','source']);}
const gate=read('supabase/functions/beagu-telemetry-v2/index.ts'),admin=read('supabase/functions/beagu-admin-dashboard-v1/index.ts'),sql=read('supabase/candidates/v11402-measurement.sql');
assert.ok(gate.indexOf('beagu_telemetry_guard_v2')<gate.indexOf('beagu_record_visit_dimensions_v1'));
assert.ok(gate.indexOf('await isActiveAdmin(req)')<gate.indexOf('beagu_record_visit_dimensions_v1'));
assert.ok(admin.indexOf('live!==true')<admin.indexOf('beagu_admin_measurement_v1'));
assert.match(sql,/revoke all on function public\.beagu_record_visit_dimensions_v1.*from public,anon,authenticated/);
assert.match(sql,/revoke all on function public\.beagu_admin_measurement_v1.*from public,anon,authenticated/);
assert.match(sql,/measurement_device is not null/);assert.match(sql,/count\(distinct visitor_id\)/);
assert.match(sql,/where event_id=p_event and visitor_id=p_visitor/);
const h=read('admin.html');for(const id of ['adminSiteHeading','adminMeasurementHeading','adminSearchHeading','adminLevelHeading','adminSecurityHeading','adminReview2026Heading','adminPerfHeading','adminHomeNoticeHeading','adminReferralFunnelHeading','adminGamesHeading'])assert.ok(h.includes('id="'+id+'"'),id);
assert.doesNotMatch(h,/id="adminMemberHeading"|id="adminMembersSearchForm"/);
assert.ok(h.indexOf('id="adminSiteHeading"')<h.indexOf('id="adminMeasurementHeading"'));assert.ok(h.indexOf('id="adminMeasurementHeading"')<h.indexOf('id="adminSearchHeading"'));assert.doesNotMatch(h,/data-site="active_registered_users"|data-security="auth_failures"|data-security="collector_errors"/);
for(const path of ['js/beagu-measurement-v1.js','js/visit-stats.js','js/beagu-admin-access-v1.js','js/beagu-page-performance-v1.js'])new vm.Script(read(path));
console.log('PASS measurement categories, privacy, admin order and guards');
