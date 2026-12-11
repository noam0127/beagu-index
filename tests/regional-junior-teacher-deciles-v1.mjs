import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=p=>fs.readFileSync(p,'utf8');
const source=read('js/school-search-card-v1.js');
class Node {
 constructor(tag){this.tag=tag;this.className='';this.children=[];this.dataset={};this.attributes={};this.classList={add:c=>{this.className+=' '+c},contains:c=>this.className.split(' ').includes(c)};}
 append(...items){this.children.push(...items);}
 after(item){this.parent?.children.splice(this.parent.children.indexOf(this)+1,0,item);}
 setAttribute(k,v){this.attributes[k]=v;}
 querySelector(sel){const visit=n=>{for(const c of n.children){if(!c||typeof c!=='object')continue;c.parent=n;if(c.className?.split(' ').includes(sel.slice(1)))return c;const found=visit(c);if(found)return found;}return null;};return visit(this);}
}
const window={};const document={createElement:t=>new Node(t),createTextNode:t=>String(t)};
vm.runInNewContext(source,{window,document});
const api=window.BeaguSchoolSearchCard;
const school={school_id:'1234567',school_name:'가상초',sido_standard:'부산',junior_teacher_ratio:0,junior_teacher_career_band:'lower'};
function card(s,level=1,sortBy='school_name'){
 const percentile=new Node('section');percentile.className='percentile-panel';return api.createCard(s,{level,sortBy,percentile}).card;
}
for(const band of ['upper','lower']){
 const c=card({...school,junior_teacher_career_band:band},2);
 assert.ok(c.querySelector('.beagu-career-highlight'));assert.equal(c.querySelector('.beagu-career-highlight').textContent,'0%');
 assert.match(c.querySelector('.beagu-career-note').textContent,/추정/);
}
assert.ok(!card(school,0).querySelector('.school-career-ratio'));
assert.ok(!card({...school,junior_teacher_ratio:null}).querySelector('.beagu-career-highlight'));
assert.ok(!card({...school,junior_teacher_career_band:null}).querySelector('.beagu-career-highlight'));
assert.ok(!card({...school,junior_teacher_ratio:101}).querySelector('.school-career-ratio'));
const sorted=card(school,2,'junior_teacher_ratio_desc');assert.ok(sorted.querySelector('.beagu-career-highlight'));assert.ok(!sorted.querySelector('.school-career-ratio'));
const sql=read('supabase/sql/20261211_regional_junior_teacher_deciles_v1.sql');
assert.match(sql,/partition by region order by ratio desc/);assert.match(sql,/partition by region order by ratio asc/);assert.match(sql,/high_min > low_max/);assert.match(sql,/n >= 10/);assert.match(sql,/from public, anon, authenticated/);
assert.match(read('supabase/functions/beagu-level-api/index.ts'),/matchedCareerBand/);
assert.doesNotThrow(()=>new vm.Script(read('js/level-search.js')));
console.log('regional junior teacher deciles: UI and static contracts passed');
