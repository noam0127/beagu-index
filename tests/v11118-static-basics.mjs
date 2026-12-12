import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const ctx={window:{}};
vm.runInNewContext(fs.readFileSync('js/public-school-basics-2026-v1.js','utf8'),ctx);
const api=ctx.window.BeaguPublicSchoolBasics2026;
const data=JSON.parse(fs.readFileSync('data/public-school-basics-2026-v1.json','utf8'));
const index=api.parseIndex(data);
assert.equal(index.size,6277);
assert.equal(data.rows.reduce((n,r)=>n+r[1],0),2217424);
for(const [id,n,t,m,s] of data.rows){const p=index.get(id);assert.equal(p.student_count,n);assert.equal(p.teacher_total,t);assert.equal(p.male_teacher_ratio,Math.round(m*10000/t)/100);assert.equal(p.second_grade_teacher_ratio,Math.round(s*10000/t)/100);}
assert.throws(()=>api.parseIndex({...data,rows:[...data.rows.slice(0,-1),data.rows[0]]}));
assert.throws(()=>api.parseIndex({...data,rows:data.rows.map((r,i)=>i===0?[r[0],r[1],0,0,0]:r)}));
// Loading, a resolved missing school, and a failed read are distinct states.
const node=()=>({children:[],dataset:{},classList:{contains:()=>false},
 append(...children){this.children.push(...children);},replaceChildren(...children){this.children=children;}});
ctx.document={createElement:node};
const host=node(),displayed=()=>host.children[1].children.map(item=>item.children[1].textContent);
api.render(host,null,false,true);assert.deepEqual(displayed(),Array(4).fill('확인 중'));
api.render(host,undefined);assert.deepEqual(displayed(),Array(4).fill('자료 없음'));
api.render(host,null,true);assert.deepEqual(displayed(),Array(4).fill('조회 실패'));
api.render(host,null,true,true);assert.deepEqual(displayed(),Array(4).fill('조회 실패'));
api.render(host,{source_year:2026,student_count:0,teacher_total:1,male_teacher_ratio:0,second_grade_teacher_ratio:0});
assert.deepEqual(displayed(),['0명','1명','0%','0%']);
ctx.window.BeaguPublic={values:r=>r||[null,null,null]};
const rows=[{school_id:'1000001',school_name:'A'},{school_id:'1000002',school_name:'B'},{school_id:'1000003',school_name:'C'},{school_id:'1000004',school_name:'D'}];
const basics=new Map([['1000001',{student_count:100,male_teacher_ratio:20,second_grade_teacher_ratio:5}],['1000002',{student_count:0,male_teacher_ratio:80,second_grade_teacher_ratio:25}],['1000003',{student_count:40,male_teacher_ratio:0,second_grade_teacher_ratio:0}]]);
const historical=new Map([['1000001',[100,null,20]],['1000002',[0,null,null]],['1000003',[20,30,40]]]);
const ids=x=>Array.from(x,r=>r.school_id);
for(const [metric,asc] of [['student_count',['1000002','1000003','1000001','1000004']],['male_teacher_ratio',['1000003','1000001','1000002','1000004']],['junior_teacher_ratio',['1000003','1000001','1000002','1000004']],['beagu_percentile_2025',['1000002','1000003','1000001','1000004']]]){
 assert.deepEqual(ids(api.rank(rows,metric,'asc',basics,historical)),asc);
 assert.deepEqual(ids(api.rank(rows,metric,'desc',basics,historical)),[...asc.slice(0,3).reverse(),'1000004']);
}
const client=fs.readFileSync('js/level-search.js','utf8');
assert.match(client,/await api\('verify'\)/);
assert.match(client,/ordered\.slice\(requestedPage\*LIMIT,\(requestedPage\+1\)\*LIMIT\)/);
assert.match(client,/const readPage=async requestedPage=>checkedRankPage/);
assert.match(client,/common2026:null/);
assert.match(client,/official\?\.student_count/);
assert.doesNotMatch(client,/beagu_historical_mean_ranked_schools_v1|beagu_official_basics_ranked_schools_v1/);
console.log('PASS 6277 static official facts, loading/missing/failure/zero states, all four global sorts, nulls, auth and existing public scope');

// 2026 province deciles use the full verified public population, not search pages.
const directory=JSON.parse(fs.readFileSync('data/public-compare-school-directory-v1.json','utf8'));
const deciles=api.teacherDeciles(directory,index),groups=new Map();
for(const [id,,region] of directory.rows){const v=index.get(id)?.second_grade_teacher_ratio;if(v===undefined)continue;if(!groups.has(region))groups.set(region,[]);groups.get(region).push([id,v]);}
assert.equal(groups.size,17);
for(const [region,entries] of groups){
 const n=entries.length,k=Math.ceil(n/10),a=entries.map(x=>x[1]).sort((x,y)=>x-y),lo=a[k-1],hi=a[n-k];
 for(const [id,v] of entries){
  const tail=lo>=hi?undefined:v<=lo?'low':v>=hi?'high':undefined,r=deciles.get(id);
  assert.equal(r?.tail,tail,id);
  if(r){assert.equal(r.region,region);assert.equal(r.value,v);assert.equal(r.n,n);assert.equal(r.count,entries.filter(x=>tail==='low'?x[1]<=lo:x[1]>=hi).length);}
 }
}
assert.throws(()=>api.teacherDeciles({...directory,count:directory.count+1},index));
assert.throws(()=>api.teacherDeciles({...directory,rows:[...directory.rows.slice(0,-1),directory.rows[0]]},index));
assert.equal(deciles.has('ZZZZZZZ'),false);
assert.match(client,/decorateTeacherDecile\(item,item\.querySelector/);
console.log('PASS: 17 province full-snapshot teacher deciles, missing and tie handling');

// The ratio keeps its highlighted percentage, without extra visible caption rows.
const ratioSource=fs.readFileSync('js/public-school-basics-2026-v1.js','utf8');
assert.doesNotMatch(ratioSource,/note\.className='glory-decile-note'|item\.append\(note\)/);
assert.match(ratioSource,/target\.replaceChildren\(mark\)/);
assert.match(ratioSource,/mark\.title=r\.region/);
assert.match(client,/if\(key==='junior_teacher_ratio'\)\{\s*source\?\.remove\(\);\s*item\.dataset\.factSource=sourceText;/);
assert.match(client,/key==='junior_teacher_ratio'\?item\.dataset\.factSource:/);
assert.match(client,/if\(official&&factKey==='junior_teacher_ratio'\)div\.title=sourceText;/);
for(const page of ['index.html','search.html','search-lv1.html','school-report.html'])assert.match(fs.readFileSync(page,'utf8'),/public-school-basics-2026-v1\.js\?v=[^" ]+-cleanratio20261213/);
assert.match(fs.readFileSync('search-lv1.html','utf8'),/level-search\.js\?v=[^" ]+-cleanratio20261213/);
console.log('PASS: ratio captions removed, highlight and year metadata preserved, cache revisions aligned');
