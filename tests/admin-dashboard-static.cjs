// Stage-2 admin dashboard security & UI checks (does not create Auth accounts).
const assert=require("node:assert/strict");
const fs=require("node:fs");
const {execFileSync}=require("node:child_process");
const file=p=>fs.readFileSync(p,"utf8");
execFileSync(process.execPath,["--check","js/beagu-admin-access-v1.js"],{stdio:"inherit"});
const html=file("admin.html"),client=file("js/beagu-admin-access-v1.js");
const api=file("supabase/functions/beagu-admin-dashboard-v1/index.ts");
const sql=file("supabase/migrations/20261120_admin_dashboard_v1.sql");
const sessionSql=file("supabase/migrations/20261120_admin_mfa_session_collector_guard.sql");
const home=file("index.html");
for(const text of ["adminDashboard","adminVisitChart","adminSearchChart","adminGameChart","adminGameCards","adminGameScores","adminAudit","adminSchoolRanking","adminMfa","adminLogin","adminPeriods"]){
 assert(html.includes('id="'+text+'"'),"Missing dashboard element "+text);
}
assert(!/visit-stats\.js|search-telemetry-v1\.js|arcade-leaderboard-v1\.js/.test(html),"No ordinary telemetry in admin page");
assert(!/href="admin\.html"|src="admin\.html"/.test(home),"Admin page must stay out of public navigation");
assert(/<meta name="robots" content="noindex,nofollow,noarchive">/.test(html));
assert(/gate\("verify"\)/.test(client) && /await loadMetrics\(\)/.test(client));
assert(/mfa\.challengeAndVerify/.test(client));
assert(/id="adminPasswordChangeForm"/.test(html));
assert(/auth\.updateUser\(\{password\}\)/.test(client));
assert(/minlength="16"/.test(html));
assert(!/adminNewPassword|adminConfirmPassword/.test(api),"No password fields in admin API");
assert(/auth\.getSession\(\)/.test(client));
assert(!/service_role|SUPABASE_SERVICE_ROLE_KEY/.test(client));
assert(/admin\.auth\.getUser\(jwt\)/.test(api));
assert(/claims\.aal!=="aal2"/.test(api));
assert(/beagu_admin_active_mfa_session/.test(api));
assert(/beagu_admin_accounts/.test(api));
assert(/beagu_admin_dashboard_v1/.test(api));
assert(/data-search="school_selections"/.test(html));
assert(/data-view="total"/.test(html));
assert(/value="selected"/.test(html));
assert(/mode==="selected"\?dashboard\.top_selected/.test(client));
assert(/v_top_selected jsonb/.test(sql));
assert(/event_type=\x27school_selected\x27 and e\.searched_at>=v_start/.test(sql));
assert(/beagu_private\.school_view_daily d/.test(sql));
assert(/beagu_admin_audit_events/.test(api));
assert(/revoke all on function public\.beagu_admin_dashboard_v1\(text\) from public, anon, authenticated/i.test(sql));
assert(/grant execute on function public\.beagu_admin_dashboard_v1\(text\) to service_role/i.test(sql));
assert(/before insert on beagu_private\.school_view_daily/.test(sessionSql));
assert(!/service_role|SUPABASE_SERVICE_ROLE_KEY/.test(html));

// DEV-0588, operations pulse reuses the authenticated analytics response.
const vm=require("node:vm");
const pulseSrc=file("js/beagu-admin-pulse-v1.js");
execFileSync(process.execPath,["--check","js/beagu-admin-pulse-v1.js"],{stdio:"inherit"});
for(const id of ["adminPulseHealth","adminPulseOnline","adminPulseGrowth",
 "adminPulseDetail","adminPulseSpeed","adminPulseFailures","adminPulseFindings",
 "adminAnalyticsDetails","adminManagementDetails"])
 assert(html.includes('id="'+id+'"'),"Missing operations UI "+id);
assert(/window\.BeaguAdminPulse\?\.renderDashboard\(data,period\)/.test(client));
assert(/window\.BeaguAdminPulse\?\.renderLive\(payload\.traffic,payload\.performance,payload\.telemetry_health\)/.test(client));
assert(!/\bfetch\s*\(|functions\.invoke\(/.test(pulseSrc),"Pulse must not make any separate requests");
const ctx={window:{},document:{getElementById:()=>null,querySelectorAll:()=>[],addEventListener:()=>{}}};
vm.runInNewContext(pulseSrc,ctx);
const pulse=ctx.window.BeaguAdminPulse;
const days=Array.from({length:14},(_,i)=>({day:new Date(Date.UTC(2026,11,7-i)).toISOString().slice(0,10),views:i<7?20:10}));
const t=pulse.weeklyVisits({as_of:"2026-12-08T10:00:00+09:00",visit_trend:days},"30d");
assert.equal(t.recent,140);assert.equal(t.previous,70);assert.equal(t.percent,100);
assert.equal(pulse.weeklyVisits({visit_trend:days},"7d"),null);
const perf=pulse.performanceSummary({rows:[{page:"school-report",operation:"navigation",samples:20,p90_ms:4000},
 {page:"search",operation:"school_search",samples:20,failures:2,failure_rate:10},
 {page:"search",operation:"school_selection",samples:20,failures:0,failure_rate:0}]});
assert.equal(perf.screen.page,"school-report");
assert.equal(perf.samples,40);assert.equal(perf.failureRate,5);
assert.equal(pulse.collectorStatus(null).kind,"unknown");
// The retired quota-guard verdict cannot prove current collector health.
assert.equal(pulse.collectorStatus({hourly_monitor:{checked_at:"2026-12-08T00:00:00Z",status:"normal"}}).kind,"unknown");
assert.equal(pulse.collectorStatus({saved_visits_24h:0}).kind,"empty");
const stored=pulse.collectorStatus({saved_visits_24h:957,latest_saved_visit:"2026-12-09T07:55:00Z",hourly_monitor:{status:"insufficient"}});
assert.equal(stored.kind,"recorded");
assert.match(stored.note,/전체 수집 성공률 미확인/);
for(const id of ["adminPulseReferralSuccess","adminPulseSurveyCompletion"])
 assert(html.includes('id="'+id+'"'),"Missing referral summary "+id);
assert.equal(pulse.referralRatio(80,100),"80.0%");
assert.equal(pulse.referralRatio(0,100),"0.0%");
for(const [n,d] of [[2,1],[0,0],[null,10],[-1,10],[1.5,10]])
 assert.equal(pulse.referralRatio(n,d),"비교 불가");
assert.equal(pulse.referralMetrics({rows:[]}),null);
assert.equal(pulse.referralMetrics({rows:[{opened:10}]}),null);
const sums=pulse.referralMetrics({rows:[{opened:10,proof_issued:8,handoffs:7,form_events:4,credited:3},{opened:20,proof_issued:18,handoffs:15,form_events:6,credited:5}]});
assert.equal(sums.opened,30);assert.equal(sums.form_events,10);
assert.equal(pulse.referralRatio(sums.form_events,sums.opened),"33.3%");

const manifest=JSON.parse(file("release-candidate.json"));
const releaseInfo=JSON.parse(file("release-info.json"));
assert.equal(manifest.version,releaseInfo.version,"Candidate manifest and release info must match");
// The current candidate summary changes with each release; preserve the shipped operations-pulse note in history.
assert.equal(manifest.summary,releaseInfo.changes[0],"Current candidate summary must match the first release note");
assert.ok(releaseInfo.changes.some(note=>typeof note==="string"&&/살피는 코트 · 관리자 운영관제 6대 지표/.test(note)),"Preserve the shipped operations-pulse release note");
const roadmap=JSON.parse(file("development-roadmap.json"));
const adminRelease=roadmap.versions.find(x=>x.version==="v1.34.06.02");
assert.equal(adminRelease?.name,"살피는 코트","administrative monitoring release must remain in version history");
assert.match(adminRelease.scope,/운영관제/);
console.log("PASS: admin dashboard syntax, MFA gating, user metrics, private aggregation, and unlisted public navigation");