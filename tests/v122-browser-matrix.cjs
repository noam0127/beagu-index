'use strict';
const a=require('node:assert/strict'),{plan,isCompact,landingPlan}=require('./helpers/browser-matrix-v122.cjs');
const pages=['index.html','search.html','statistics.html','games.html','challenge.html','school-report.html','faq.html','culture-reports.html','search-lv1.html','levels.html','survey.html','release-policy.html','about.html','ai-guide.html','research.html','methodology.html','school-culture.html','teacher-transfer.html','work-environment.html','democratic-culture.html','arcade-history.html'];
const n=p=>p.cases.reduce((s,c)=>s+c.pages.length,0);
const p=plan(pages,['tests/v11500-harmonious-browser.cjs']);
a.equal(p.mode,'compact');a.equal(n(p),24);
a.deepEqual(p.cases.filter(c=>c.interactive).map(c=>c.width),[1280,390]);
for(const file of ['index.html','search.html','statistics.html','school-report.html','games.html','challenge.html','search-lv1.html'])for(const w of [1280,390])a.ok(p.cases.some(c=>!c.robot&&c.width===w&&c.pages.includes(file)));
for(const changed of [null,[],['index.html'],['js/unknown.js'],['styles/beagu-harmonious-court-v11500.css'],['supabase/functions/beagu-level-api/index.ts'],['tests/other.cjs'],['.github/workflows/clean-release-validation.yml'],['../bad']]){const full=plan(pages,changed);a.equal(full.mode,'full');a.equal(n(full),189);}
a.equal(isCompact(['docs/releases/v122.md']),true);
a.throws(()=>plan(pages.filter(x=>x!=='index.html'),['release-info.json']));
console.log('PASS compact 24 page visits, full 189 page fallback, critical desktop/mobile and unknown-change fail-closed');
const lp=landingPlan(['scripts/test-school-first-landing.cjs']);a.equal(lp.home.length+lp.static.length*7+lp.guides.length*9,27);const fullLanding=landingPlan(['index.html']);a.equal(fullLanding.home.length+fullLanding.static.length*7+fullLanding.guides.length*9,108);a.equal(landingPlan(null,true).home.length,1);console.log('PASS landing matrix 108 -> 27 and separate WebKit representative case');
a.equal(isCompact(['tests/site-release-packaging.py']),true);console.log('PASS packaging history-only adjustment retains compact eligibility');
