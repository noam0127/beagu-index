'use strict';
// DEV-0567: one reviewed aggregate snapshot, never a general data-directory exemption.
const assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const FILE='data/regional-culture-stories-v1.json';
const DIGEST='5a00f03b902cb8c01a1bb70f4f9dc917de2376ef6f934bb0243da7a02806a24f';
const REGIONS=['서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주'];
const exact=(object,keys)=>assert.deepEqual(Object.keys(object).sort(),keys.split(' ').sort());
function reviewedRegionalStories(read){
 const source=read(FILE),d=JSON.parse(source);
 // Re-publication of changed data requires a fresh reviewed snapshot and digest.
 assert.equal(createHash('sha256').update(source).digest('hex'),DIGEST,'reviewed regional aggregate bytes');
 exact(d,'schema asOf scope note regions');
 assert.equal(d.schema,1);assert.equal(d.asOf,'2026-12-07');assert.equal(d.scope,'regional_public_culture_summary_v1');
 assert.deepEqual(d.regions.map(r=>r.region),REGIONS);
 assert.match(d.note,/학교별 응답 비율의 평균/);assert.match(d.note,/지도 참여 현황과 집계 대상/);
 const metrics=new Map(JSON.parse(read('scripts/regional-culture-metrics-v1.json')).metrics.map(m=>[m.id,m]));
 let total=0;
 for(const r of d.regions){
  exact(r,r.note===undefined?'region stories':'region stories note');
  assert.ok(r.stories.length>=2&&r.stories.length<=5);assert.equal(new Set(r.stories.map(s=>s.id)).size,r.stories.length);
  if(r.note!==undefined)assert.ok(typeof r.note==='string'&&r.note.length<=300);
  for(const s of r.stories){
   exact(s,'id kind title text evidence years');total++;
   const metric=metrics.get(s.id);assert.ok(metric,'only reviewed metric IDs');
   assert.ok(Object.values(metric.titles).includes(s.title),'only reviewed metric titles');
   assert.ok(['recurring','new_2026','current_2026'].includes(s.kind));
   assert.ok(s.years.every(y=>Number.isInteger(y)&&metric.years[String(y)]));
   assert.equal(new Set(s.years).size,s.years.length);
   assert.ok(s.kind==='recurring'?s.years.length>=2:s.years.length===1&&s.years[0]===2026);
   if(s.kind==='new_2026')assert.equal(metric.historicalClass,'current_only');
   for(const [key,max] of [['title',100],['text',600],['evidence',800]]){
    assert.ok(typeof s[key]==='string'&&s[key].trim()&&s[key].length<=max);
    assert.doesNotMatch(s[key],/[<>@]|https?:|school_id|service_role|sb_secret_|eyJ/i,'no identifiers, markup, links or credentials in aggregate copy');
   }
   const values=[...s.evidence.matchAll(/(202[3-6]) (\S+) (\d+\.\d)% · 다른 지역 (\d+\.\d)%/g)];
   assert.deepEqual(values.map(v=>Number(v[1])),s.years);
   for(const v of values){assert.equal(v[2],r.region);assert.ok(Number(v[3])<=100&&Number(v[4])<=100);}
   const sample=s.evidence.match(/ · (202[3-6])년 유효 학교: (\S+) ([\d,]+)개교 · 다른 지역 ([\d,]+)개교$/);
   assert.ok(sample,'explicit year and both sample sizes');assert.equal(Number(sample[1]),s.years.at(-1));assert.equal(sample[2],r.region);
   assert.ok(Number(sample[3].replaceAll(',',''))>=10&&Number(sample[4].replaceAll(',',''))>=10,'minimum published school counts');
  }
 }
 assert.equal(total,57);const jeju=d.regions.at(-1);assert.match(jeju.note,/10개교/);assert.ok(jeju.stories.every(s=>!s.years.includes(2026)));
 return new Set([FILE]);
}
module.exports=reviewedRegionalStories;
