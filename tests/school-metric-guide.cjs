'use strict';
// Check only the shipped public snapshots. Participation and published
// percentiles have different populations, as do address and education groups.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const source=read('school-report.html');
const guide=source.match(/<dialog id="infoDialog"[\s\S]*?<\/dialog>/)[0];
const years=new Map(Array.from(guide.matchAll(/<details data-guide-year="(\d{4})">([\s\S]*?)<\/details>/g),m=>[+m[1],m[2]]));
assert.deepEqual([...years.keys()],[2026,2025,2024,2023]);
const schoolCount=n=>n.toLocaleString('ko-KR')+'개교';
const history=require('../data/public-lv0-percentiles-v1.2.json');
for(const [i,year] of history.years.entries()){
 const records=history.rows.filter(r=>Number.isFinite(r.percentiles[i]));
 assert.equal(new Set(records.map(r=>r.school_id)).size,records.length);
 assert.ok(years.get(year).includes(schoolCount(records.length)));
 if(year<2025){
  assert.equal(history.percentile_methods[year],'기존 공개 검증 백분위');
  assert.match(years.get(year),/공개 백분위.*당시 검증값/);
  continue;
 }
 // The public 2025 projection contains only ranked values. Check every
 // published percentile against its first tied rank at the SQL precision.
 assert.match(history.percentile_methods[year],/8영역.*1,458개교.*동점/);
 assert.match(years.get(year),/8개 영역.*낮은 순/);
 const values=records.map(r=>r.percentiles[i]).sort((a,b)=>a-b);
 let first=0;
 for(const [k,v] of values.entries()){
  if(k===0||values[k-1]!==v)first=k;
  assert.equal(v,Math.round(10000*first/(values.length-1))/100);
 }
}
const methodology=read('methodology.html');
assert.match(methodology,/Q01~Q13.*반올림 전 존중 평균을 내림차순/);
assert.match(years.get(2026),/Q01~Q13.*반올림하기 전에 높은 순/);
assert.doesNotMatch(years.get(2026),/\d개교/);
const questions=require('../data/public-statistics-question-catalog-v1.json').years[2026];
for(const [group,start,n] of [['수직성·조직의 선택권',1,13],['학교문화 유형',14,4]]){
 assert.deepEqual(questions.items.filter(q=>q.group===group).map(q=>q.id),
  Array.from({length:n},(_,i)=>'Q'+String(start+i).padStart(2,'0')));
}
const index=require('../js/public-metric-drilldown-v1.js')(
 require('../data/public-compare-school-directory-v1.json'),require('../data/public-school-basics-2026-v1.json'),
 history,require('../data/public-school-address-groups-v1.json'));
for(const metric of ['student_count','teacher_total','male_teacher_ratio','second_grade_teacher_ratio']){
 const edu=index.list({year:2026,metric,kind:'edu'}),admin=index.list({year:2026,metric,kind:'admin'});
 const valid=edu.rows.filter(r=>r.key!=='재외한국학교').reduce((n,r)=>n+r.valid,0);
 assert.equal(edu.method,'EQUAL_SCHOOL_WEIGHT');
 assert.ok(guide.includes('교육행정 기준 '+schoolCount(valid)));
 assert.ok(guide.includes('행정구역 기준 '+schoolCount(admin.valid)));
}
console.log('PASS school metric guide, historical public counts, 2025 percent-rank, 2026 survey and comparison definitions');
