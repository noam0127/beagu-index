'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const d=JSON.parse(fs.readFileSync('docs/596-detail-metric-inventory-v1.json','utf8'));
const html=fs.readFileSync('school-report.html','utf8');
const cat=JSON.parse(html.match(/<script type="application\/json" id="embeddedCatalog">([\s\S]*?)<\/script>/)[1]).years;
const w={};new Function('window',fs.readFileSync('js/2026-questionnaire-options-v1.2.js','utf8'))(w);
const keys=new Set();for(const r of d.records){const k=r.year+':'+r.id;assert.ok(!keys.has(k));keys.add(k);assert.deepEqual(Object.keys(r.scope_status),['national','province','office','school']);assert.ok(Object.values(r.scope_status).every(x=>x===r.status));if(r.status==='EXISTING_PUBLIC_COMPARE')assert.equal(r.level,0);if(r.level===1||r.level===2||r.level===null)assert.ok(r.status!=='EXISTING_PUBLIC_COMPARE');}
for(const [year,v] of Object.entries(cat))for(const q of v.items)assert.ok(keys.has(year+':'+q.id));
for(const [qid,m] of Object.entries(w.Beagu2026Questionnaire))if(m.kind==='grid')for(let i=0;i<m.rows.length;i++)assert.ok(keys.has('2026:'+qid+'.row'+i));
for(const qid of ['Q31','Q50','Q51'])assert.equal(d.records.find(x=>x.year===2026&&x.id===qid).status,'EXCLUDED_PRIVATE');
assert.equal(d.records.filter(x=>x.status==='EXISTING_PUBLIC_COMPARE').length,4);
assert.equal(d.records.filter(x=>x.id==='beagu_percentile').length,4);
assert.equal(d.records.filter(x=>x.id.startsWith('domain:')).length,8);
assert.ok(!d.records.some(x=>Object.hasOwn(x,'value')||Object.hasOwn(x,'school_id')||Object.hasOwn(x,'respondent_count')));
console.log('PASS #596 inventory coverage / protected and categorical status / no values');

// Stage27: separately inventory score definitions and source routes without enabling numeric access.
for(let i=1;i<=13;i++){const q='Q'+String(i).padStart(2,'0');const r=d.records.find(x=>x.year===2026&&x.id==='vi_score:'+q);assert.equal(r.status,'BLOCKED_AUTH_SERVER');assert.equal(r.level,1);assert.equal(r.minimum,0);assert.equal(r.maximum,100);assert.equal(d.records.find(x=>x.year===2026&&x.id===q).status,'REVIEW_MODE_ONLY');}
for(const year of [2023,2024])for(const label of ['교육지원청','시도','학교명'])assert.equal(d.records.find(x=>x.year===year&&x.id==='legacy_identity:'+label).status,'NOT_AGGREGATABLE');
const allow=html.match(/const allow=\{\s*2024:\{([\s\S]*?)\},\s*2025:\{([\s\S]*?)\}\s*\};/);assert.ok(allow);
for(let i=1;i<=2;i++)for(const m of allow[i].matchAll(/([A-Z]{1,2}):'([^']+)'/g)){const r=d.records.find(x=>x.year===2023+i&&x.id==='edited:'+m[1]);assert.equal(r.label,m[2]);assert.equal(r.level,2);assert.ok(['NOT_AGGREGATABLE','BLOCKED_AUTH_SERVER'].includes(r.status));}
assert.equal(d.dynamic_audit.verified_vi_numeric_definitions,13);assert.equal(d.dynamic_audit.approved_privacy_reviewed_release_metric_rows,0);assert.equal(d.dynamic_audit.edited_ui_allowlist_items,d.records.filter(x=>x.id.startsWith('edited:')).length);
assert.equal(d.records.find(x=>x.year===2025&&x.id==='edited:AC').label,'학교 만족도');
console.log('PASS #596 dynamic numeric definitions and edited allowlist inventory');

// Stage28: validate historical population preflight through the existing inventory suite.
require('./596-historical-roster-preflight-v1.cjs');

// Stage30: offline candidate CSV and protected comparison manifest audits; never opens a new route.
require('./596-roster-candidate-audit-v1.cjs');
require('./596-protected-comparison-preflight-v1.cjs');

// Stage31: offline historical percentile calculation rehearsal, never enables a public route.
require('./596-historical-percentile-candidate-v1.cjs');

// Stage32: verify existing public pilot coverage without recording numeric values.
const pilotAudit=d.historical_percentile_candidate.stage32;
const hist=JSON.parse(fs.readFileSync('data/public-lv0-percentiles-v1.2.json','utf8')),dir=JSON.parse(fs.readFileSync('data/public-compare-school-directory-v1.json','utf8')),presence=JSON.parse(fs.readFileSync('data/public-2023-2025-school-records-v2.json','utf8'));
const pilot=dir.rows.find(r=>r[0]===pilotAudit.pilot_school_id),historic=hist.rows.find(r=>r.school_id===pilot[0]);
assert.equal(pilot[1],'유천초등학교');assert.equal(pilot[2],'강원');assert.equal(pilotAudit.same_name_school_count,dir.rows.filter(r=>r[1]===pilot[1]).length);assert.equal(pilotAudit.same_name_school_count,3);
for(const [i,y] of hist.years.entries()){assert.deepEqual(pilotAudit.years[i],{year:y,public_numeric_present:typeof historic.percentiles[i]==='number',public_status:historic.statuses[i],participation_present:presence.schoolIdsByYear[String(y)].includes(pilot[0]),historical_jurisdiction_verified:false});assert.equal(pilotAudit.years[i].public_numeric_present,true);}
assert.equal(pilotAudit.comparison_enabled,false);

// Stage33: protected eight-domain synthetic rehearsal, never a public route.
require('./596-protected-domain-candidate-v1.cjs');
assert.equal(d.protected_comparison_preflight.stage33.comparison_enabled,false);
assert.equal(d.protected_comparison_preflight.stage33.domain_count,8);

// Stage34: VI numeric catalog rehearsal only, never promotes inventory statuses.
assert.equal(d.protected_comparison_preflight.stage34.metric_count,13);
assert.equal(d.protected_comparison_preflight.stage34.comparison_enabled,false);
require('./596-vi-score-candidate-v1.cjs');

// Stage35: source-year-specific official facts, synthetic rehearsal only.
const officialStage=d.existing_aggregate_audit.stage35;
assert.equal(officialStage.numeric_display_tuples,18);assert.equal(officialStage.comparison_enabled,false);
const officialDefs=require('../scripts/596-official-fact-candidate-v1.cjs').definitions;
assert.deepEqual(officialDefs,d.records.filter(x=>x.id.startsWith('official:')&&x.kind==='numeric').map(x=>({year:x.year,source_year:x.source_year,metric:x.id,unit:x.unit,level:x.level,scale:x.unit==='%'?2:0})));
require('./596-official-fact-candidate-v1.cjs');
