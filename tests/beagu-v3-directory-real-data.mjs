import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {publicDirectory,lookupSchools} from '../preview/beagu-v3/core.mjs';
import {parseNatural,exactSchoolCandidates} from '../preview/beagu-v3/query.mjs';
import {lookupHandoff,regionStoryHandoff} from '../preview/beagu-v3/directory-handoff.mjs';
import {researchCards} from '../preview/beagu-v3/research.mjs';
const directory=JSON.parse(readFileSync(new URL('../data/public-compare-school-directory-v1.json',import.meta.url),'utf8'));
const research=JSON.parse(readFileSync(new URL('../data/research-stories-v1.json',import.meta.url),'utf8'));
// Historical fixture clock is test-only: never bypass production freshness.
const realNow=Date.now,stamp=Date.parse(directory.generated_at);
let rows,passed=0;
function eq(actual,expected,label){assert.deepEqual(actual,expected,label);passed++}
try {
 Date.now=()=>stamp+1;
 rows=publicDirectory(directory);
 eq(rows.length,directory.count,'published directory schema/count');
 Date.now=()=>stamp+7*86400000+1;
 assert.throws(()=>publicDirectory(directory),e=>e.code==='stale');passed++;
} finally {Date.now=realNow}
const direct=(region,office)=>rows.filter(r=>r.region===region&&(!office||r.district===office)).length;
const n=direct('부산','부산광역시동래교육지원청');
assert.ok(n>0);passed++;
eq(lookupSchools(rows,'부산','region').total,direct('부산'),'province exact');
eq(lookupSchools(rows,'부산 동래','region').total,n,'office alias');
eq(lookupSchools(rows,'부산광역시 동래교육지원청','region').total,n,'full office alias');
eq(lookupSchools(rows,'부산광역시동래교육지원청','region').total,n,'full office name');
eq(lookupSchools(rows,'부산 동래구','region').total,0,'no legal-district inference');
eq(lookupSchools(rows,'서울 동래','region').total,0,'province isolation');
eq(lookupSchools(rows,'강원 강릉','region').total,direct('강원','강원특별자치도강릉교육지원청'),'Gangneung office');
eq(exactSchoolCandidates(rows,'유천초').length,rows.filter(r=>r.name==='유천초등학교').length,'duplicate names retained');
const scoped=exactSchoolCandidates(rows,'강원 유천초');
eq(scoped.length,1,'province scoped exact');
eq(scoped[0].region,'강원','province scoped identity');
eq(lookupSchools(rows,'강원 유천초','school').items[0].id,scoped[0].id,'scope lookup');
eq(lookupSchools(rows,'유천초','school').items[0].name,'유천초등학교','exact names first');
eq(parseNatural('강원 유천초 찾아줘'),{kind:'lookup',field:'school',query:'강원 유천초'},'natural scoped lookup');
eq(parseNatural('강원 유천초와 강릉초 비교해줘'),{kind:'compareSchools',names:['강원 유천초','강릉초'],year:null},'natural scoped compare');
eq(exactSchoolCandidates(rows,'서울 유천초').length,0,'no invented match');
eq(lookupHandoff({kind:'lookup',field:'school',query:'강원 유천초'}).href,'../../index.html','unverified scoped query not sent to old UI');
eq(lookupHandoff({kind:'lookup',field:'school',query:'유천초'}).href,'../../index.html','unverified name not forwarded');
try{
 Date.now=()=>stamp+1;
 const snapshot={rows,generatedAt:directory.generated_at};
 eq(lookupHandoff({kind:'lookup',field:'school',query:'유천초'},snapshot).href,'../../index.html','ambiguous public name not prefilled');
 eq(lookupHandoff({kind:'lookup',field:'school',query:'강릉초'},snapshot).href,'../../index.html?q='+encodeURIComponent('강릉초등학교'),'unique verified canonical name handoff');
 for(const q of ['부산','부산 동래','부산광역시동래교육지원청'])eq(regionStoryHandoff({kind:'lookup',field:'region',query:q},snapshot)?.href,'../../survey.html?region='+encodeURIComponent('부산')+'#tc-region-stories','verified province story handoff');
 eq(regionStoryHandoff({kind:'lookup',field:'region',query:'부산 동래구'},snapshot),null,'no administrative district inference');
 Date.now=()=>stamp+8*86400000;
 eq(regionStoryHandoff({kind:'lookup',field:'region',query:'부산'},snapshot),null,'expired story handoff');
}finally{Date.now=realNow}
for(const year of [2023,2024,2025,2026,'change']){
 const result=researchCards(research,year);
 assert.ok(result.cards.length&&result.cards.every(c=>c.evidence.sample&&c.evidence.source&&c.evidence.period&&c.evidence.limitations.length));passed++;
}
console.log('PASS '+passed+' actual public snapshot integration assertions; directory used a historical test clock only');
