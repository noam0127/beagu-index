'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
function audit(d,html,js,api,fac,assert){
 const cat=JSON.parse(html.split('<script type="application/json" id="embeddedCatalog">')[1].split('</script>')[0]).years;
 const keys=new Map(),scopes=['national','province','office','school'];
 for(const r of d.records){
  const key=r.year+':'+r.id;assert.ok(!keys.has(key));keys.set(key,r);
  assert.deepEqual(Object.keys(r.scope_status),scopes);
  assert.ok(Object.values(r.scope_status).every(x=>x===r.status));
  assert.ok(!['value','school_id','respondent_count','raw_response'].some(k=>Object.hasOwn(r,k)));
  if(r.status==='EXISTING_PUBLIC_COMPARE')assert.equal(r.level,0);
 }
 for(const [y,v] of Object.entries(cat))for(const q of v.items)assert.ok(keys.has(y+':'+q.id),'unreviewed question '+y+':'+q.id);
 const w={};new Function('window',js)(w);let grid=0;
 for(const [id,m] of Object.entries(w.Beagu2026Questionnaire))if(m.kind==='grid')for(let j=0;j<m.rows.length;j++){grid++;assert.ok(keys.has('2026:'+id+'.row'+j));}
 const allow=html.match(/const allow=\{\s*2024:\{([\s\S]*?)\},\s*2025:\{([\s\S]*?)\}\s*\};/);assert.ok(allow);
 const edited=[];
 for(let i=1;i<=2;i++){const rows=[...allow[i].matchAll(/([A-Z]{1,2}):'([^']+)'/g)];edited.push({year:2023+i,count:rows.length});for(const m of rows){const r=keys.get((2023+i)+':edited:'+m[1]);assert.equal(r.label,m[2]);assert.equal(r.level,2);assert.ok(['NOT_AGGREGATABLE','BLOCKED_AUTH_SERVER'].includes(r.status));}}
 for(const q of ['Q31','Q50','Q51'])assert.equal(keys.get('2026:'+q).status,'EXCLUDED_PRIVATE');
 const select={historical_percentile:r=>r.id==='beagu_percentile'&&r.year<2026,official_facts:r=>r.id.startsWith('official:')&&r.kind==='numeric',domains:r=>r.id.startsWith('domain:'),vi_scores:r=>r.id.startsWith('vi_score:')};
 const expected={historical_percentile:3,official_facts:18,domains:8,vi_scores:13};let total=0;
 const families={};
 for(const [name,fn] of Object.entries(select)){const rows=d.records.filter(fn);assert.equal(rows.length,expected[name]);total+=rows.length;families[name]=rows.map(x=>({year:x.year,id:x.id,source_year:x.source_year??null,level:x.level,status:x.status,scope_status:x.scope_status}));assert.ok(rows.every(x=>x.status!=='EXISTING_PUBLIC_COMPARE'));}
 assert.equal(total,42);
 assert.deepEqual(d.records.filter(x=>x.status==='EXISTING_PUBLIC_COMPARE').map(x=>x.id).sort(),['student_count','teacher_total','male_teacher_ratio','second_grade_teacher_ratio'].sort());
 assert.ok(html.includes("const labels=['공동주택 평균 공시가격','승진 가산점 참고','2023년 9·4 참여율'];"));
 assert.ok(html.includes('state.tier===2&&state.authLevel>=2'));assert.ok(html.includes('remoteSchoolDesignations2026'));assert.ok(api.includes('remoteSchoolDesignations2026'));
 const p={year:2026,id:'promotion_designation_reference',label:'승진 가산점 참고',kind:'categorical',level:2,status:'NOT_AGGREGATABLE',scope_status:Object.fromEntries(scopes.map(k=>[k,'NOT_AGGREGATABLE']))};assert.ok(!keys.has(p.year+':'+p.id));
 const defs=fac.match(/const defs=\[([\s\S]*?)\];/)[1];
 const facilities=[...defs.matchAll(/\['([^']+)','[^']+','([^']+)'\]/g)].map(m=>({id:m[1],label:m[2],kind:'categorical',comparison_enabled:false}));
 assert.equal(new Set(facilities.map(x=>x.id)).size,facilities.length);
 return {archived_record_count:d.records.length,archived_scope_cells:d.records.length*4,embedded_questions_by_year:Object.fromEntries(Object.entries(cat).map(([y,v])=>[y,v.items.length])),grid_rows_2026:grid,edited_allowlist:edited,offline_numeric_candidate_families:families,additional_display_record:p,facility_display_definitions:facilities,comparison_enabled:false,production_ready:false};
}
const read=p=>fs.readFileSync(p,'utf8');
const d=JSON.parse(read('docs/596-detail-metric-inventory-v1.json')),meta=JSON.parse(read('docs/596-detail-metric-inventory-recheck-v2.json'));
const result=audit(d,read('school-report.html'),read('js/2026-questionnaire-options-v1.2.js'),read('supabase/functions/beagu-level-api/index.ts'),read('js/school-facilities-v11126.js'),assert);
for(const k of Object.keys(result))assert.deepEqual(result[k],meta[k]);
console.log('PASS #596 current inventory recheck, 42 blocked numeric candidates, categorical reference/facilities');
