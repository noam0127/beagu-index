import releaseContract from './helpers/release-contract.cjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=p=>fs.readFileSync(p,'utf8');
const json=p=>JSON.parse(read(p));
const expected=[...Array.from({length:20},(_,i)=>'q'+String(i+1).padStart(3,'0')).filter(s=>s!=='q004'),...Array.from({length:30},(_,i)=>'r'+String(i+1).padStart(3,'0'))];
const studySourceId={'study-2026-actual-rest':'2026-real-rest','study-2026-safe-voice':'2026-safe-voice','study-2026-satisfaction-staying':'2026-satisfaction-staying'};
const studySlugs=Object.keys(studySourceId);
const publicResearch=json('data/research-stories-v1.json').crossSection.years.flatMap(y=>y.cards);
for(const [audience,dir] of [['human','publications/human'],['agent','agents/editorials']]){
 const index=json(dir+'/index.json');
 const allowed=audience==='agent'?[...expected,...studySlugs]:expected;
 assert.equal(index.audience,audience);
 assert.deepEqual(index.items.map(r=>r.slug).sort(),allowed.slice().sort());
 assert.deepEqual(fs.readdirSync(dir).filter(n=>n.endsWith('.json')).sort(),['index.json',...allowed.map(s=>s+'.json')].sort());
 for(const item of index.items){
  const doc=json(dir+'/'+item.slug+'.json');
  assert.equal(doc.slug,item.slug);assert.equal(doc.audience,audience);assert.equal(doc.visibility,'public');
  assert.equal(doc.category,studySlugs.includes(item.slug)?'analysis2026':item.slug.startsWith('q')?'qa':'report');
  assert.equal(doc.title,item.title);
  if(studySlugs.includes(item.slug)){
   const publicCard=publicResearch.find(card=>card.id===studySourceId[item.slug]);
   assert.ok(publicCard,'Missing reviewed public research card: '+item.slug);
   assert.equal(doc.canonical_url,item.url);
   assert.ok(doc.body.includes(publicCard.evidence.sample),'Preserve source sample: '+item.slug);
   assert.ok(doc.body.includes(publicCard.evidence.analysisId),'Preserve source analysis ID: '+item.slug);
   assert.ok(doc.body.includes('https://baeguindex.com/data/research-stories-v1.json'),'Public source attribution: '+item.slug);
   assert.match(doc.body,/자발적|탐색적/,'Explain research limitations: '+item.slug);
  }
  for(const key of ['title','body','source','limitations'])assert.ok(typeof doc[key]==='string'&&doc[key].trim(),item.slug+': '+key);
  assert.doesNotMatch(doc.title,/비밀번호에 심은 비밀|참여 인증의 역사적·철학적 의미/);
 }
 console.log('PASS',audience,'19 Q&A + 30 reports +',audience==='agent'?'3 sourced research briefs':'0 research briefs',allowed.length,'individual public files');
}
const plan=json('publications/editorial-level-plan.json');
assert.equal(plan.current_access,'public');
assert.deepEqual(Object.keys(plan.future_levels).sort(),expected.slice().sort());
for(const s of expected)assert.ok([0,1,2].includes(plan.future_levels[s]));
for(const s of expected.filter(s=>s.startsWith('q')))assert.equal(plan.future_levels[s],0);
assert.equal(Object.values(plan.future_levels).filter(v=>v===1).length,5);
assert.equal(Object.values(plan.future_levels).filter(v=>v===2).length,3);
const meta=json('release-info.json');assert.ok(releaseContract.hasFeature('editorialPublication',meta.version));assert.equal(meta.name,releaseContract.validateCandidate().name);assert.equal(json('release-candidate.json').version,meta.version);
assert.doesNotMatch(read('faq.html'),/id="beagu-question-form"|비공개 질문 접수|질문은 비공개 접수/);
assert.doesNotMatch(read('js/beagu-culture-board-public-v1.js'),/submit_question/);
assert.match(read('js/beagu-release-info-v1.js'),/document\.body\.append\(footer\)/);
console.log('PASS v1.14.07 release metadata, planned levels, no private question composer');
