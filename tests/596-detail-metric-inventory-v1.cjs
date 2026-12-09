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
