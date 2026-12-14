'use strict';
const fs=require('node:fs'), assert=require('node:assert/strict'),vm=require('node:vm');
const sql=fs.readFileSync('supabase/migrations/20261120_telemetry_guard_decision_monitoring.sql','utf8');
const html=fs.readFileSync('admin.html','utf8');
const edge=fs.readFileSync('supabase/functions/beagu-admin-dashboard-v1/index.ts','utf8');
const js=fs.readFileSync('js/beagu-admin-access-v1.js','utf8');
new vm.Script(js,{filename:'js/beagu-admin-access-v1.js'});
assert.match(sql,/create table if not exists beagu_private\.beagu_telemetry_guard_decisions_v2/);
assert.match(sql,/alter table beagu_private\.beagu_telemetry_guard_decisions_v2 enable row level security/);
assert.match(sql,/revoke all on beagu_private\.beagu_telemetry_guard_decisions_v2 from public,anon,authenticated/);
assert.match(sql,/revoke all on function public\.beagu_admin_telemetry_health_v2\(\)/);
assert.match(sql,/grant execute on function public\.beagu_admin_telemetry_health_v2\(\) to service_role/);
assert.match(sql,/create or replace function public\.beagu_telemetry_guard_v2/);
for(const reason of ['allowed','source_limit','id_rotation']) assert.ok(sql.includes("'"+reason+"'"));
for(const guard of ['v_min>v_limit_min','v_hour>v_limit_hour','v_5m>100','v_1h>400']) assert.ok(sql.includes(guard),guard);
assert.doesNotMatch(sql,/\b(ip_address|user_agent|email|password|token_sha256)\b/i);
assert.match(edge,/claims\.aal!=="aal2"/);
assert.match(edge,/beagu_admin_active_mfa_session/);
assert.match(edge,/admin\.rpc\("beagu_admin_telemetry_health_v2"\)/);
assert.match(edge,/telemetry_health:telemetryResult\.error\?null:telemetryResult\.data/);
assert.match(html,/id="adminTelemetryHealthPanel"/);
assert.match(html,/id="adminTelemetryAsOf"/);
assert.match(html,/js\/beagu-admin-access-v1\.js\?v=(?:160|11402|11406|1160-dev8|12806-light2|12902-tidy1|visitref20261208(?:-ops2)?|20261209-referral-rates|config-recovery-2001602)"/);
if(html.includes('1160-dev8')||html.includes('20261209-referral-rates')){assert.match(js,/BeaguLinkInflowAdmin\?\.mount\(proof\.role\)/);assert.match(js,/BeaguLinkInflowAdmin\?\.reset\(\)/);}
assert.match(js,/function renderTelemetryHealth\(data\)/);
assert.match(js,/renderTelemetryHealth\(payload\.telemetry_health\)/);
assert.match(js,/renderTelemetryHealth\(null\)/);
assert.match(html,/id="adminTelemetryHourlyStatus"/);
assert.match(html,/방문 기록 수집 현황/);
assert.doesNotMatch(html,/data-telemetry="guard_(?:attempts|allowed|source_limited|id_rotation_limited)"/);
const healthSource=js.slice(js.indexOf('  function renderTelemetryHealth(data){'),js.indexOf('  async function refreshLiveTraffic(){'));
assert.ok(healthSource.startsWith('  function renderTelemetryHealth(data){'));
assert.doesNotMatch(healthSource,/data\.(?:guard_attempts|hourly_monitor)/);
function renderHealth(data){
 const elements={saved:{textContent:''},adminTelemetryAsOf:{textContent:''},adminTelemetryHourlyStatus:{textContent:''}};
 const context={document:{querySelector:selector=>{
   assert.equal(selector,'[data-telemetry="saved_visits_24h"]');return elements.saved;
 }},$:id=>elements[id],num:n=>String(n),input:data};
 vm.runInNewContext(healthSource+'\nrenderTelemetryHealth(input);',context);
 return elements;
}
const actual=renderHealth({saved_visits_24h:43,latest_saved_visit:'2026-12-08T01:10:03Z',guard_attempts:0,
 hourly_monitor:{status:'warning',alert_codes:['visit_gap_suspected'],checked_at:'2026-12-08T01:07:00Z'}});
assert.equal(actual.saved.textContent,'43');
assert.match(actual.adminTelemetryAsOf.textContent,/2026/);
assert.match(actual.adminTelemetryHourlyStatus.textContent,/실제 저장 43건/);
assert.doesNotMatch(actual.adminTelemetryHourlyStatus.textContent,/표본 부족|누락 의심|정상|이상 신호 없음/);
const empty=renderHealth({saved_visits_24h:0,latest_saved_visit:null});
assert.equal(empty.saved.textContent,'0');
assert.match(empty.adminTelemetryHourlyStatus.textContent,/구분할 수 없습니다/);
for(const input of [null,{}, {saved_visits_24h:null},{saved_visits_24h:''},{saved_visits_24h:-1}]){
 const unavailable=renderHealth(input);
 assert.equal(unavailable.saved.textContent,'확인 불가');
 assert.match(unavailable.adminTelemetryHourlyStatus.textContent,/확인 불가/);
}
const unknownTime=renderHealth({saved_visits_24h:'2',latest_saved_visit:'invalid'});
assert.equal(unknownTime.saved.textContent,'2');
assert.match(unknownTime.adminTelemetryAsOf.textContent,/저장 시각 확인 불가/);
const monitorSql=fs.readFileSync('supabase/migrations/20261121_telemetry_hourly_monitor.sql','utf8');
assert.match(monitorSql,/beagu_telemetry_hourly_checks_v1 enable row level security/);
assert.match(monitorSql,/revoke all on beagu_private\.beagu_telemetry_hourly_checks_v1 from public,anon,authenticated/);
assert.match(monitorSql,/beagu_telemetry_hourly_check_v1/);
assert.match(monitorSql,/v_attempts>=30/);
assert.match(monitorSql,/v_rejected>=10/);
assert.match(monitorSql,/v_visit_allowed>=20 and v_saved=0/);
assert.match(monitorSql,/7 \* \* \* \*/);
assert.match(monitorSql,/hourly_monitor/);
assert.doesNotMatch(monitorSql,/\b(ip_address|user_agent|email|password)\b/i);
console.log('PASS: private historical telemetry contracts and actual saved-visit admin status');

if(html.includes('12902-tidy1')||html.includes('visitref20261208')||html.includes('20261209-referral-rates')){
 const edited=fs.readFileSync('js/beagu-2026-edited-admin-v1.js','utf8');new vm.Script(edited);
 for(const id of ['adminReport129Cards','adminReport129Status','adminUtmCopy129','adminUtmStatus129'])assert.ok(html.includes('id="'+id+'"'),id);
 assert.match(js,/eventGroups129\(rows,metric,second,scale\)/);
 assert.match(js,/info\.detail_entries\/info\.searches/);
 assert.match(js,/names\[1\]\+" "\+shown\(r\.second\)/);
 assert.match(js,/plays===null\|\|plays===0/);
 assert.match(edited,/warning\.hidden=warningList\.childElementCount===0/);
 assert.match(edited,/s\.automaticEnabled===true/);
 assert.match(html,/env\(safe-area-inset-bottom,0px\)/);
}
