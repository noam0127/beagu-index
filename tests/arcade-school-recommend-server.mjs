import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const s=readFileSync('supabase/functions/arcade-leaderboard/index.ts','utf8'),a=s.indexOf('const recommendationCache='),b=s.indexOf('// Admin identity is derived',a);assert.ok(a>=0&&b>a);
const code=s.slice(a,b).replace('new Map<string,{until:number,ids:string[]}>()','new Map()').replace('new Map<string,Promise<string[]>>()','new Map()').replace('tier:Difficulty):Promise<SchoolChoice|null>','tier)').replace(' as Array<{school_id:string}>','').replace('new Set<string>(),found:string[]','new Set(),found');
let queries=0,calls=0,revoked=false,fail=false;
const db=async path=>{queries++;if(fail)throw Error('db_unavailable');const p=new URLSearchParams(path.split('?')[1]);assert.equal(p.get('survey_year'),'in.(2023,2024,2025)');assert.equal(p.get('publication_status'),'eq.PUBLISHED');assert.equal(p.get('privacy_reviewed'),'eq.true');assert.equal(p.get('limit'),'120');const offset=Number(p.get('offset'));return Array.from({length:12},(_,i)=>({school_id:String(offset+i)}));};
const resolveSchool=async id=>{calls++;return {school_id:id,school_name:'Fixture',eligible:!revoked,difficulty:'hard'};};
const make=()=>new Function('db','resolveSchool',code+'\nreturn recommendSchool;')(db,resolveSchool);
const recommend=make(),out=await Promise.all([recommend('hard'),recommend('hard')]);assert.ok(out.every(x=>x?.eligible&&x.difficulty==='hard'));assert.equal(queries,1);assert.equal(calls,5);
revoked=true;assert.equal(await recommend('hard'),null);revoked=false;
assert.equal(await recommend('easy'),null);assert.ok(queries<=5&&calls<=55);
fail=true;await assert.rejects(make()('normal'),/db_unavailable/);fail=false;
let broad=false;const fallback=new Function('db','resolveSchool',code+'\nreturn recommendSchool;')(async path=>{const p=new URLSearchParams(path.split('?')[1]);if(p.has('percentile'))return [];broad=true;return [{school_id:'mixed'}]},async id=>({school_id:id,school_name:'Fixture',eligible:true,difficulty:'hard'}));
assert.equal((await fallback('hard')).school_id,'mixed');assert.equal(broad,true);
assert.match(s,/if\(params.has\("recommend"\)\)\{const tier=rankTier/);assert.match(s,/const years=\[2023,2024,2025\];/);assert.doesNotMatch(s,/survey_year:"in.\(2023,2024,2025,2026\)"/);
// Exercise the public game resolver with real zero and an irrelevant 2026 row.
const {stripTypeScriptTypes}=await import('node:module');
const resolver=s.slice(s.indexOf('async function resolveSchool('),s.indexOf('\n}',s.indexOf('async function resolveSchool('))+2);
for(const newest of [0,100]){
 const fake=async path=>{
  const params=new URLSearchParams(path.split('?')[1]);
  if(path.startsWith('schools?'))return [{school_id:'FIX0001',school_name:'Fixture',sido_standard:'서울'}];
  assert.ok(path.startsWith('beagu_school_report_yearly?'));assert.equal(params.get('survey_year'),'in.(2023,2024,2025)');
  return [{survey_year:2023,percentile:0},{survey_year:2025,percentile:40},{survey_year:2026,percentile:newest}];
 };
 const read=new Function('db',stripTypeScriptTypes(resolver)+'\nreturn resolveSchool;')(fake);
 const choice=await read('FIX0001');assert.equal(choice.difficulty,'normal');assert.deepEqual(choice.available_years,[2023,2025]);assert.equal(choice.source_year,2025);
}
console.log('PASS bounded recommendation scans, coalescing, revocation, mixed-year fallback, outage and publication gate');
