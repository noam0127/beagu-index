'use strict';
// Preview only: this module never authorizes a release or changes workflow triggers.
const groups={
  "release-integrity": [
    "clean-release-validation",
    "direct-pages-controller-validation"
  ],
  "authorization-privacy": [
    "2026-lv2-immediate",
    "levelup-provisional-v1",
    "lv2-sms-consent",
    "participation-code-v2-validation",
    "participation-code-validation",
    "postit-member-auth",
    "postit-validation"
  ],
  "school-data": [
    "2026-lv2-bars",
    "manual-master-validation",
    "perf-static-directory-lv1-cache-validation",
    "school-facilities-v11126",
    "school-likes-validation",
    "school-loading-rls-validation",
    "school-view-client-validation",
    "school-views-combined-validation"
  ],
  "browser-ui": [
    "participation-code-browser",
    "school-first-landing",
    "search-compare-unity",
    "v11500-harmonious-browser"
  ],
  "ai-mcp-publication": [
    "ai-open-court-v11211",
    "v11300-public-ai-candidate",
    "v11400-connected-court",
    "v11401-discovery",
    "v11402-measurement",
    "v11403-citation-code-only",
    "v11406-communication-court",
    "v11407-story-court"
  ],
  "games-challenge": [
    "arcade-smoke",
    "challenge-lv2-account-entry",
    "challenge-referral-stage1"
  ],
  "admin-telemetry": [
    "2026-review-admin-validation",
    "admin-access-validation",
    "admin-dashboard-security",
    "admin-live-traffic-validation",
    "admin-page-performance-validation",
    "admin-telemetry-health",
    "site-release-manager-validation",
    "telemetry-gateway-v2-validation"
  ],
  "readiness": [
    "release-readiness-report"
  ]
};
function compile(policy,groups){
 const paths=[...policy.required,policy.reporter].map(x=>x.path);
 const out=Object.entries(groups).map(([id,items])=>({id,paths:items.map(x=>".github/workflows/"+x+".yml")}));
 const actual=out.flatMap(x=>x.paths);
 if(out.length!==8||out.some(x=>!x.paths.length)||new Set(actual).size!==actual.length||new Set(paths).size!==paths.length||actual.length!==paths.length||paths.some(x=>!actual.includes(x)))throw Error("incomplete or duplicate workflow coverage");
 if(!out[0].paths.includes(policy.official_path)||out.at(-1).paths[0]!==policy.reporter.path||out.at(-1).paths.length!==1)throw Error("official/readiness identity missing");
 return out;
}
function assess(plan,sha,rows){
 if(!/^[a-f0-9]{40}$/.test(sha))throw Error("invalid SHA");
 const required=new Map(plan.flatMap(g=>g.paths.map(p=>[p,g.id])));
 if(!Array.isArray(rows)||rows.length!==required.size)return false;
 const seen=new Set();
 for(const r of rows){if(seen.has(r.path)||required.get(r.path)!==r.group||!required.has(r.path)||r.sha!==sha||r.status!=="completed"||r.conclusion!=="success"||!Number.isSafeInteger(r.id)||r.id<=0||!Number.isSafeInteger(r.attempt)||r.attempt<=0)return false;seen.add(r.path);}
 return seen.size===required.size;
}
function selfTest(policy,groups){
 const plan=compile(policy,groups),sha="a".repeat(40);
 const rows=plan.flatMap(g=>g.paths.map(p=>({path:p,group:g.id,sha,status:"completed",conclusion:"success",id:1,attempt:1})));
 let checks=0;const expect=(v)=>{if(!v)throw Error("fixture failed "+checks);checks++};
 expect(rows.length===41);expect(plan.length===8);expect(assess(plan,sha,rows));
 for(const patch of [{sha:"b".repeat(40)},{conclusion:"failure"},{conclusion:"skipped"},{status:"queued"},{attempt:0},{id:0},{group:"wrong"},{path:"unknown"}])expect(!assess(plan,sha,rows.map((r,i)=>i===0?{...r,...patch}:r)));
 expect(!assess(plan,sha,rows.slice(1)));expect(!assess(plan,sha,[...rows.slice(1),rows[1]]));expect(!assess(plan,sha,[...rows,rows[0]]));
 for(const kind of ["missing","duplicate","unknown"]){let broken=JSON.parse(JSON.stringify(groups));if(kind==="missing")broken["release-integrity"].pop();if(kind==="duplicate")broken["release-integrity"].push(broken["authorization-privacy"][0]);if(kind==="unknown")broken["release-integrity"][0]="fake";let rejected=false;try{compile(policy,broken)}catch{rejected=true}expect(rejected);}
 return {checks,groups:plan.map(g=>({id:g.id,count:g.paths.length})),covered:rows.length};
}
module.exports={groups,compile,assess,selfTest};
if(require.main===module)console.log(JSON.stringify(selfTest(require('./ci-readiness-policy.json'),groups),null,2));
