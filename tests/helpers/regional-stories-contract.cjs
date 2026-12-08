'use strict';
// One reviewed aggregate snapshot; never a general data-directory exemption.
const assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const FILE='data/regional-culture-stories-v1.json';
const DIGEST='10977960a43f4863bbc24bb40a3696a79e46a6d9a06efdc48ebccb47d89e5061';
const BASE_STORIES_DIGEST='61e67c5096deadc6275c645e5d1f83b63a60622e14cbc8c636c4178c08356fca';
const REGIONS=['서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주'];
const BASE_COUNTS=[5,5,3,3,3,3,3,3,4,3,3,3,3,3,5,3,2];
const PROFILE_IDS=new Set(['profile_small_schools_le60','profile_large_schools_ge600','profile_male_teacher_ratio','profile_second_grade_teacher_ratio','profile_0904_participation_mean']);
const exact=(object,keys)=>assert.deepEqual(Object.keys(object).sort(),keys.split(' ').sort());
const digest=value=>createHash('sha256').update(value).digest('hex');
function evidence(story,region){
 const values=[...story.evidence.matchAll(/(202[3-6]) (\S+) (\d+\.\d)% · 다른 지역 (\d+\.\d)%/g)];
 assert.deepEqual(values.map(v=>Number(v[1])),story.years);
 for(const v of values){assert.equal(v[2],region);assert.ok(Number(v[3])<=100&&Number(v[4])<=100);}
 const sample=story.evidence.match(/ · (202[3-6])년 유효 학교: (\S+) ([\d,]+)개교 · 다른 지역 ([\d,]+)개교$/);
 assert.ok(sample,'explicit year and both sample sizes');assert.equal(Number(sample[1]),story.years.at(-1));assert.equal(sample[2],region);
 assert.ok(Number(sample[3].replaceAll(',',''))>=10&&Number(sample[4].replaceAll(',',''))>=10,'minimum published school counts');
}
function publicStory(story,region){
 exact(story,'id kind title text evidence years');
 for(const [key,max] of [['title',100],['text',600],['evidence',800]]){
  assert.ok(typeof story[key]==='string'&&story[key].trim()&&story[key].length<=max);
  assert.doesNotMatch(story[key],/[<>@]|https?:|school_id|service_role|sb_secret_|eyJ/i,'no identifiers, markup, links or credentials in aggregate copy');
 }
 assert.equal(new Set(story.years).size,story.years.length);evidence(story,region);
}
function reviewedRegionalStories(read){
 const source=read(FILE),d=JSON.parse(source);
 assert.equal(digest(source),DIGEST,'reviewed regional aggregate bytes');
 exact(d,'schema asOf scope note profileAsOf profileNote regions');
 assert.equal(d.schema,2);assert.equal(d.asOf,'2026-12-07');assert.equal(d.profileAsOf,'2026-12-08T09:28:45+09:00');assert.equal(d.scope,'regional_public_stories_v2');
 assert.deepEqual(d.regions.map(r=>r.region),REGIONS);
 assert.match(d.note,/학교별 응답 비율의 평균/);assert.match(d.note,/지도 참여 현황과 집계 대상/);
 assert.ok(d.profileNote.length<=600);assert.match(d.profileNote,/학교/);assert.match(d.profileNote,/평균/);
 const metrics=new Map([...JSON.parse(read('scripts/regional-culture-metrics-v1.json')).metrics,...JSON.parse(read('scripts/regional-culture-additions-metrics-v1.json')).metrics].map(m=>[m.id,m]));
 let total=0,profiles=0;
 for(const [index,r] of d.regions.entries()){
  exact(r,r.note===undefined?'region profileStories stories':'region profileStories stories note');
  assert.equal(r.stories.length,BASE_COUNTS[index]+1,'one additional culture finding for each region');
  assert.ok(Array.isArray(r.profileStories)&&r.profileStories.length<=5);
  const combined=[...r.profileStories,...r.stories];assert.equal(new Set(combined.map(s=>s.id)).size,combined.length);
  if(r.note!==undefined)assert.ok(typeof r.note==='string'&&r.note.length<=300);
  for(const s of r.profileStories){
   profiles++;publicStory(s,r.region);assert.equal(s.kind,'school_profile');assert.ok(PROFILE_IDS.has(s.id));
   assert.deepEqual(s.years,[s.id==='profile_0904_participation_mean'?2023:2026]);
  }
  for(const s of r.stories){
   total++;publicStory(s,r.region);const metric=metrics.get(s.id);assert.ok(metric,'only reviewed metric IDs');
   assert.ok(Object.values(metric.titles).includes(s.title),'only reviewed metric titles');
   assert.ok(['recurring','new_2026','current_2026','historical_snapshot'].includes(s.kind));
   assert.ok(s.years.every(y=>Number.isInteger(y)&&metric.years[String(y)]));
   if(s.kind==='historical_snapshot')assert.deepEqual(s.years,[2025]);
   else assert.ok(s.kind==='recurring'?s.years.length>=2:s.years.length===1&&s.years[0]===2026);
   if(s.kind==='new_2026')assert.equal(metric.historicalClass,'current_only');
  }
 }
 const original=d.regions.map((r,i)=>({region:r.region,stories:r.stories.slice(0,BASE_COUNTS[i])}));
 assert.equal(digest(JSON.stringify(original)),BASE_STORIES_DIGEST,'all original 57 findings remain exactly intact');
 assert.equal(total,74);assert.ok(profiles>0);
 const jeju=d.regions.at(-1);assert.match(jeju.note,/10개교/);assert.ok(jeju.stories.every(s=>!s.years.includes(2026)));
 assert.equal(jeju.stories.at(-1).kind,'historical_snapshot');
 return new Set([FILE]);
}
module.exports=reviewedRegionalStories;
