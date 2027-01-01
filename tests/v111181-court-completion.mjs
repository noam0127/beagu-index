import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=p=>readFileSync(p,'utf8');
let calls=[],fail=false;
const rpc=async(name,args)=>{
 assert.equal(name,'beagu_school_game_points');
 const ids=args.p_school_ids;assert.ok(ids.length<=40);
 calls.push(ids);
 if(fail)return {data:null,error:{message:'fixture failure'}};
 return {data:ids.filter(id=>id!=='0000003').map(id=>({school_id:id,points:id==='0000001'?0:12})),error:null};
};
const ctx={window:{},supabaseClient:{rpc}};
vm.runInNewContext(read('js/school-game-points-v1.js'),ctx);
const api=ctx.window.BeaguSchoolGamePoints;
const rows=[{school_id:'0000001',school_name:'가'},{school_id:'0000002',school_name:'나'},{school_id:'0000003',school_name:'다'}];
const totals=await api.readTotals(rows.map(r=>r.school_id));
assert.equal(totals.get('0000001'),0);assert.equal(totals.get('0000002'),12);assert.equal(totals.has('0000003'),false);
assert.deepEqual(Array.from(api.rank(rows,totals,'desc'),r=>r.school_id),['0000002','0000001','0000003']);
assert.deepEqual(Array.from(api.rank(rows,totals,'asc'),r=>r.school_id),['0000001','0000002','0000003']);
const nodes=rows.map(r=>({dataset:{schoolGamePoints:r.school_id},textContent:'—',isConnected:true,setAttribute(){},closest(selector){return selector==='.school-card'?{dataset:{accessLevel:'1'}}:null;}}));
const cardHost=children=>({querySelectorAll:()=>children,contains:node=>children.includes(node)});
await api.refreshCards(cardHost(nodes));
assert.equal(nodes[0].textContent,'0 P');assert.equal(nodes[1].textContent,'12 P');assert.equal(nodes[2].textContent,'자료 없음');
await api.readTotals(Array.from({length:81},(_,i)=>String(i+100).padStart(7,'0')));
assert.ok(calls.some(ids=>ids.length===40));
fail=true;await assert.rejects(api.readTotals(['0000001']),/POINTS_UNAVAILABLE/);
nodes[0].textContent='—';await api.refreshCards(cardHost([nodes[0]]));assert.equal(nodes[0].textContent,'불러오기 실패');
const card={window:{}};vm.runInNewContext(read('js/school-search-card-v1.js'),card);
const fmt=card.window.BeaguSchoolSearchCard.formatHousingPrice;
for(const [input,expected] of [[127000000,'1.27억'],[85000000,'0.85억'],[350000000,'3.5억'],[200000000,'2억'],[0,'자료 없음'],['','자료 없음'],[undefined,'자료 없음'],[NaN,'자료 없음'],[326123000,'3.26억'],[580712000,'5.81억'],[99999999,'1억'],[83000000,'0.83억'],['326,123,000원','3.26억'],[null,'자료 없음']])assert.equal(fmt(input),expected);
const html=read('search-lv1.html'),client=read('js/level-search.js'),server=read('supabase/functions/beagu-level-api/index.ts'),compare=read('js/statistics-compare.js');
assert.match(html,/value="game_points">게임포인트/);
assert.match(html,/value="housing_price_won"[^>]* disabled>/);
if(client.includes('const SORT_GROUPS=')){
 // Verify the new grouped menu behavior, not just the former single-option syntax.
 const node=()=>({children:[],append(...items){this.children.push(...items);}});
 const select={dataset:{},value:'address',groups:[],replaceChildren(fragment){this.groups=fragment.children;}};
 const ctx={document:{createDocumentFragment:node,createElement:node},Option:function(text,value){this.textContent=text;this.value=value;},$:()=>select,viewerTier:1,sortDirection:'asc',updateSortDirection(){}};
 const start=client.indexOf('  const SORT_GROUPS='),end=client.indexOf('  function showUpgrade(){',start);
 assert.ok(start>=0&&end>start);
 vm.runInNewContext(client.slice(start,end)+'\nthis.sortMenuTest={syncSortMenu,sortAllowed};',ctx);
 const {syncSortMenu,sortAllowed}=ctx.sortMenuTest;
 const options=()=>select.groups.flatMap(g=>g.children);
 syncSortMenu();assert.equal(options().length,13);assert.equal(options().filter(x=>!x.disabled).length,10);// v2.02.45: 승진 가산점·0904 참여율은 Lv.2 잠금
 for(const key of ['september_participation_rate']){assert.equal(options().find(x=>x.value===key).disabled,true);assert.equal(sortAllowed(key,1),false);assert.equal(sortAllowed(key,0),false);}assert.equal(options().find(x=>x.value==='promotion_designation').disabled,true);assert.equal(sortAllowed('promotion_designation',1),false);assert.equal(sortAllowed('promotion_designation',0),false);
 assert.equal(options().find(x=>x.value==='housing_price_won').disabled,true);assert.equal(sortAllowed('housing_price_won',1),false);assert.equal(options().find(x=>x.value==='beagu_percentile_2026').disabled,false);assert.equal(sortAllowed('beagu_percentile_2026',1),true);assert.equal(sortAllowed('beagu_percentile_2026',0),false);
 assert.equal(sortAllowed('game_points',1),true);assert.equal(sortAllowed('like_count',0),true);assert.equal(options().find(x=>x.value==='like_count').disabled,false);
 ctx.viewerTier=2;syncSortMenu();assert.equal(options().filter(x=>!x.disabled).length,13);const keys=options().map(x=>x.value);assert.deepEqual(keys.slice(keys.indexOf('male_teacher_ratio'),keys.indexOf('male_teacher_ratio')+3),['male_teacher_ratio','september_participation_rate','game_points']);assert.deepEqual(keys.slice(1,3),['school_name','promotion_designation']);assert.equal(sortAllowed('september_participation_rate',2),true);assert.equal(sortAllowed('promotion_designation',2),true);
 assert.equal(options()[0].value,'address');assert.equal(options().at(-1).value,'like_count');
 select.value='housing_price_won';ctx.sortDirection='desc';ctx.viewerTier=1;syncSortMenu();
 assert.equal(select.value,'address');assert.equal(ctx.sortDirection,'asc');assert.equal(options().find(x=>x.value==='housing_price_won').disabled,true);
 assert.match(client,/sortAllowed\(\$\('regionSort'\)\.value,viewerTier\)/);
}else{
 assert.match(client,/option\.disabled=!isLv2/);
 assert.match(client,/viewerTier>=2\|\|\$\('regionSort'\)\.value!=='housing_price_won'/);
}
assert.match(client,/BeaguSchoolGamePoints\.rank\(rows,localRankPoints\.totals,direction\)/);
assert.match(client,/ordered\.slice\(requestedPage\*LIMIT,\(requestedPage\+1\)\*LIMIT\)/);
assert.match(server,/sort==='housing_price_won'&&Number\(session\.access_level\)<2/);
assert.match(server,/\['district_housing_price_mean','september_participation_rate'\]\.includes\(fact_key\)\?2:/);
assert.match(compare,/key==='district_housing_price_mean' && \(!state\.sessionToken \|\| state\.authLevel<2\)/);
const cardSource=read('js/school-search-card-v1.js');
assert.match(cardSource,/card\.append\(percentile,el\('div','glory-record-years'\)\);\s*addFacts\(card,school,level\)/);
assert.match(cardSource,/const pointsLabel=el\('span','glory-points-label'\);const trophy=el\('span','','🏆'\);trophy\.setAttribute\('aria-hidden','true'\);pointsLabel\.append\(trophy,document\.createTextNode\(' 게임포인트'\)\);points\.append\(pointsLabel,amount,experience\);\s*card\.append\(points\);\s*updateRecordedYears\(card,\[\]\)/);
console.log('PASS offline point batch, zero/missing/failure, sort, rounding and tier contracts');
