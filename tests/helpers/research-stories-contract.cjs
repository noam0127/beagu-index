'use strict';
// One reviewed, anonymous aggregate snapshot. This never exempts a data directory.
const assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const FILE='data/research-stories-v1.json';
const DIGEST='9a10852643b02dd2ebbc749630223d0803d80945ff357728823236fd71491d64';
const CROSS_IDS=[
 ['2023-verbal-report','2023-unofficial-work'],
 ['2024-unofficial-work','2024-verbal-report','2024-social-club'],
 ['2025-work-allocation','2025-sick-leave','2025-voice','2025-satisfaction'],
 ['2026-safe-voice','2026-real-rest','2026-satisfaction-staying']
];
const LONG_IDS=['2025-2026-complaint-team','2025-2026-neulbom','2025-2026-yearbook','2025-2026-milk'];
const exact=(object,keys)=>{
 assert.ok(object&&typeof object==='object'&&!Array.isArray(object),'plain aggregate object');
 assert.deepEqual(Object.keys(object).sort(),keys.split(' ').sort(),'only reviewed aggregate fields');
};
function text(value,max=1800){
 assert.ok(typeof value==='string'&&value.trim()===value&&value.length>0&&value.length<=max,'bounded, nonempty public copy');
 // No markup, external/private file links, e-mail, phone, UUID, raw school identifiers or secrets.
 assert.doesNotMatch(value,/[<>@]|https?:|www\.|mailto:|libfile[_-]|oai-library:|school[_-]?(?:id|code|name)|service[_-]role|sb_secret_|eyJ[A-Za-z0-9_-]{12}|\b01[016789]-?\d{3,4}-?\d{4}\b|\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b/i,'anonymous text only');
}
function evidence(e){
 exact(e,'kind source analysisId period sample method limitations');
 for(const key of ['kind','source','analysisId','period','sample','method'])text(e[key]);
 assert.ok(Array.isArray(e.limitations)&&e.limitations.length>=2&&e.limitations.length<=4,'explicit study limits');
 for(const note of e.limitations)text(note);
 assert.match(e.source,/^배구지수 (?:4개년 문항·보기 재검증|검증대장 v0\.4\.01|연구 v2\.(?:07|09|14|23)) · /,'reviewed evidence references only');
}
function card(c,extra){
 exact(c,'id title kicker summary stat teacherQuestion evidence'+(extra?' '+extra:''));
 for(const key of ['id','title','kicker','summary','teacherQuestion'])text(c[key],key==='summary'?650:180);
 assert.match(c.id,/^202[3-6](?:-2026)?-[a-z-]+$/);
 exact(c.stat,'label value unit');
 text(c.stat.label,160);text(c.stat.value,24);text(c.stat.unit,8);
 evidence(c.evidence);
}
function validate(d){
 exact(d,'schema asOf scope intro crossSection longitudinal');
 assert.equal(d.schema,1);assert.equal(d.asOf,'2026-12-08');assert.equal(d.scope,'public_teacher_research_stories_v1');text(d.intro,300);
 const cross=d.crossSection;exact(cross,'label description years');
 assert.equal(cross.label,'그때, 우리 학교의 모습');text(cross.description,300);
 assert.ok(Array.isArray(cross.years));assert.deepEqual(cross.years.map(y=>y.year),[2023,2024,2025,2026]);
 let total=0;
 for(const [index,y] of cross.years.entries()){
  exact(y,'year intro scopeNote cards');text(y.intro,180);text(y.scopeNote,600);
  assert.ok(Array.isArray(y.cards));assert.deepEqual(y.cards.map(c=>c.id),CROSS_IDS[index]);
  for(const c of y.cards){
   total++;card(c,y.year<2026?'count':'');
   assert.ok(c.id.startsWith(String(y.year)+'-'));assert.match(c.evidence.period,new RegExp('^'+y.year+'년 조사'));
   assert.match(c.evidence.limitations.join(' '),/자발적으로 참여한 응답/);
   assert.match(c.evidence.limitations.join(' '),/전국 학교나 교사 전체의 비율을 뜻하지 않습니다/);
   if(y.year<2026){
    assert.equal(c.evidence.kind,'원응답 집계');exact(c.count,'numerator denominator');
    const {numerator:n,denominator:den}=c.count;
    assert.ok(Number.isSafeInteger(n)&&Number.isSafeInteger(den)&&den>=10&&n>=0&&n<=den,'valid aggregate numerator and denominator');
    assert.equal(c.stat.unit,'%');assert.match(c.stat.value,/^\d{1,3}\.\d$/);
    assert.equal(c.stat.value,(n*100/den).toFixed(1),'percentage rounded from the disclosed denominator');
    assert.equal(c.evidence.sample,'문항 유효 응답 '+den.toLocaleString('en-US')+'건 중 '+n.toLocaleString('en-US')+'건','counts in prose agree');
   }else{
    assert.equal(c.evidence.kind,'탐색 분석');
    if(c.stat.unit==='건'){
     assert.match(c.stat.value,/^[1-9]\d{1,5}$/);assert.ok(c.evidence.sample.includes(c.stat.value+'응답'),'analysis-specific sample count');
    }else{
     assert.equal(c.id,'2026-satisfaction-staying');assert.equal(c.stat.unit,'%p');assert.equal(c.stat.value,'8.44');
     assert.match(c.evidence.method,/반올림 전/);assert.match(c.evidence.limitations.join(' '),/같은 사람을 여러 해 추적한 결과가 아닙니다/);
     assert.match(c.evidence.limitations.join(' '),/실제 전출·퇴직률이나 교직 이탈률이 아닙니다/);
    }
   }
  }
 }
 assert.equal(total,12,'twelve reviewed annual snapshots');
 assert.match(cross.years[0].scopeNote,/중·고교/);assert.match(cross.years[0].scopeNote,/초등학교만의 결과는 아닙니다/);
 assert.match(cross.years[1].scopeNote,/수치를 그대로 잇지 않습니다/);
 assert.match(cross.years[3].scopeNote,/잠정/);
 const longitudinal=d.longitudinal;exact(longitudinal,'label description scopeNote cards');
 assert.equal(longitudinal.label,'시간이 들려주는 변화');text(longitudinal.description,300);text(longitudinal.scopeNote,600);
 assert.match(longitudinal.scopeNote,/2025→2026년 학교 단위 잠정 비교/);
 assert.match(longitudinal.scopeNote,/해마다 응답한 선생님은 다를/);
 assert.match(longitudinal.scopeNote,/학교별 ‘있다’ 응답 비율의 평균/);
 assert.match(longitudinal.scopeNote,/전국 학교의 시행률은 아닙니다/);
 assert.ok(Array.isArray(longitudinal.cards));assert.deepEqual(longitudinal.cards.map(c=>c.id),LONG_IDS);
 for(const c of longitudinal.cards){
  card(c,'comparison');const p=c.comparison;
  exact(p,'fromLabel toLabel from to unit');assert.equal(p.fromLabel,'2025년');assert.equal(p.toLabel,'2026년');assert.equal(p.unit,'%');
  for(const value of [p.from,p.to])assert.ok(Number.isFinite(value)&&value>=0&&value<=100,'school means in percentage range');
  assert.equal(c.stat.unit,'%p');assert.match(c.stat.value,/^[+-]\d{1,2}\.\d{2}$/);
  const delta=p.to-p.from;
  assert.equal(c.stat.value,(delta>=0?'+':'')+delta.toFixed(2),'signed percentage-point change from the two school means');
  assert.equal(c.stat.label,'학교별 ‘있다’ 응답 비율 평균의 변화');
  assert.equal(c.evidence.kind,'학교 단위 잠정 비교');assert.equal(c.evidence.analysisId,'H148');assert.equal(c.evidence.period,'2025→2026년 조사');
  const sample=c.evidence.sample.match(/^같은 학교로 연결한 (\d+)학교쌍 · 응답 (\d+)건 \/ (\d+)건$/);
  assert.ok(sample,'paired-school count and both response counts');
  const [schools,fromRows,toRows]=sample.slice(1).map(Number);
  assert.ok(schools>=10&&schools<=490&&fromRows>=schools&&toRows>=schools,'valid paired-school aggregate sample');
  assert.match(c.evidence.method,/각 학교의 ‘있다’ 응답 비율/);assert.match(c.evidence.method,/학교마다 같은 비중으로 평균/);
  assert.match(c.evidence.method,/‘모름’과 빈칸은 제외/);assert.match(c.evidence.method,/다중 비교를 고려한 q=\./);
  const limits=c.evidence.limitations.join(' ');
  assert.match(limits,/2025년 당시 코드·개폐교·개명 이력의 검증이 남아/);
  assert.match(limits,/해마다 응답한 선생님은 다를/);
  assert.match(limits,/교사 개인의 변화를 확정하지 않습니다/);
  assert.match(limits,/전국 학교의 시행률이 아니라 양년 유효 응답이 있는 학교쌍의 평균/);
  assert.match(limits,/독립 재현은 이 분석에서 미완료/);
 }
 return d;
}
function reviewedResearchStories(read){
 const source=read(FILE);
 assert.equal(createHash('sha256').update(source).digest('hex'),DIGEST,'reviewed research aggregate bytes');
 validate(JSON.parse(source));
 return new Set([FILE]);
}
module.exports=reviewedResearchStories;
module.exports.validate=validate;
