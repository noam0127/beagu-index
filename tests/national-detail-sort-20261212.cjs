const assert=require('node:assert/strict');
const {aggregateSortRows,AGGREGATE_SORTS,NATIONAL_REMOTE_SORTS,validateNationalRank}=require('../js/region-personal-feed-v1.js');
const schools=[{id:'A000001',name:'가초',region:'서울',office:'A'},{id:'A000002',name:'나초',region:'부산',office:'B'},{id:'A000003',name:'다초',region:'서울',office:'C'}];
const basics=new Map([['A000001',{student_count:0,teacher_total:2}],['A000002',{student_count:30,teacher_total:5}]]);
const history=new Map([['A000001',{percentiles:[20,30,40]}],['A000002',{percentiles:[40,null,80]}]]);
const order=(sort,direction,level)=>aggregateSortRows(schools,basics,history,level,sort,direction).rows.map(x=>x.school.id);
assert.deepEqual(order('student_count','desc',1),['A000002','A000001','A000003']);
assert.deepEqual(order('student_count','asc',1),['A000001','A000002','A000003']);
assert.deepEqual(order('student_count','desc',0),['A000003','A000002','A000001']);
assert.deepEqual(order('history','desc',1),['A000002','A000001','A000003']);
assert.deepEqual(order('history_2023','asc',1),['A000001','A000002','A000003']);
assert.equal(aggregateSortRows(schools,basics,history,1,'student_count','desc').valid,2);
assert.equal(aggregateSortRows(schools,basics,history,0,'history','desc').def[0],'school_name');
assert.equal(AGGREGATE_SORTS.length,10);
console.log('national detail sort fixtures passed');

assert.equal(NATIONAL_REMOTE_SORTS.length,8);
assert.equal(NATIONAL_REMOTE_SORTS.filter(d=>d[2]===0).length,2);
const sample={total:1,valid:1,page:0,schools:[{id:'A000001',name:'가초',region:'서울',office:'A',value:0}]};
const likes=NATIONAL_REMOTE_SORTS.find(d=>d[0]==='like_count');
assert.equal(validateNationalRank(sample,likes,0).rows[0].value,0);
assert.throws(()=>validateNationalRank({...sample,page:1},likes,0));
assert.throws(()=>validateNationalRank({...sample,schools:[{...sample.schools[0],region:'재외한국학교'}]},likes,0));
assert.throws(()=>validateNationalRank({...sample,schools:[{...sample.schools[0],value:-1}]},likes,0));
assert.throws(()=>validateNationalRank({...sample,valid:2},likes,0));

// The checked-in candidate is never applied to an operating database by this test.
const fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const sql=read('docs/dev0779-national-rank-install-candidate.sql'),edge=read('supabase/functions/beagu-level-api/index.ts');
assert.match(sql,/SECURITY INVOKER SET search_path=''/);
assert.match(sql,/REVOKE ALL ON FUNCTION public\.beagu_national_rank_v1[^\n]+FROM PUBLIC,anon,authenticated/);
assert.match(sql,/GRANT EXECUTE ON FUNCTION public\.beagu_national_rank_v1[^\n]+TO service_role/);
assert.match(sql,/p_level=0 AND p_sort IN \('address','like_count'\) AND NOT p_summary/);
assert.match(sql,/beagu_2026_civic_publication_hold/);
assert.match(sql,/d\.decision='REVOKE'/);
assert.match(sql,/HAVING count\(\*\)=1/);
assert.match(sql,/LIMIT 20 OFFSET/);
assert.match(edge,/if\(body\.scope==='national'\)return await nationalRank\(0\)/);
assert.match(edge,/if\(body\.scope==='national'\)return await nationalRank\(Number\(session\.access_level\)\)/);
assert.match(edge,/const current=await check\(req\);if\(!current\|\|Number\(current\.access_level\)!==tier\)/);

// Central release: nationwide 2026 data must not reach Lv.0/1, including summaries.
assert.equal(NATIONAL_REMOTE_SORTS.find(d=>d[0]==='beagu_percentile_2026')[2],2);
assert.ok(sql.includes("p_sort NOT IN ('beagu_percentile_2026','housing_price_won'"));
assert.ok(sql.includes("WHERE p_level=2 AND (p_summary OR p_sort='beagu_percentile_2026')"));
assert.ok(sql.includes("CASE WHEN p_level=2 THEN jsonb_build_object(\n 'beagu_percentile_2026'"));
assert.ok(edge.includes("const keys=['view_count','like_count','game_points',...(tier===2?['beagu_percentile_2026'"));
assert.ok(edge.includes("...(tier>=1?['view_count','game_points']:[]),...(tier===2?['beagu_percentile_2026'"));
assert.ok(read('js/level-search.js').includes("sort==='beagu_percentile_2026'&&viewerTier!==2"));
