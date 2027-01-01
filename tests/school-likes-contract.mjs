import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
import releaseContract from './helpers/release-contract.cjs';
const read=p=>readFileSync(p,'utf8'),src=read('js/school-likes-v1.js'),api=read('supabase/functions/beagu-level-api/index.ts'),sql=read('supabase/school-likes-v1.sql');
new Script(src);
assert.match(sql,/primary key\(school_id,visitor_id\)/);
assert.match(sql,/on conflict\(school_id,visitor_id,like_day\) do nothing/);
assert.match(sql,/s\.access_level in \(1,2,3\)/);
assert.match(sql,/visitor_id=actor and like_day=today/);
assert.match(sql,/created_at at time zone 'Asia\/Seoul'/);
assert.match(api,/admin\.rpc\('beagu_school_like_set_v1'/);
assert.match(sql,/beagu_has_earned_challenge_visitor\(s\.identity_visitor_id\) is true/);
assert.match(api,/p_digest:digest/);
assert.match(src,/g!==epoch\|\|t!==token\(\)/);
for(const p of ['search.html','search-lv1.html','school-report.html'])assert.match(read(p),/js\/school-likes-v1.js/);
// Public sorting and aggregate counts are available at every tier; daily changes require verified Lv1 or above.
for(const p of ['search.html','search-lv1.html']){
 const html=read(p),menu=html.match(/<select id="(?:publicSort|regionSort)"[^>]*>([\s\S]*?)<\/select>/)[1];
 const entries=[...menu.matchAll(/<option value="([^"]+)"([^>]*)>([^<]*)<\/option>/g)];
 if(p==='search.html'){
  // v2.02.45(석담님 2027-01-01 22:50 지시): 승진 가산점 정렬은 Lv.2부터 — 비회원 공개 화면에는 옵션 자체가 없다.
  assert.equal(entries.length,12);assert(!entries.some(x=>x[1]==='promotion_designation'));
  assert.deepEqual(entries.slice(0,3).map(x=>x[1]),['address','school_name','like_count']);
  assert.equal(entries.filter(x=>!x[2].includes('disabled')).length,3);
 }else{
  assert.equal(entries.length,13);
  const male=entries.findIndex(x=>x[1]==='male_teacher_ratio');assert.deepEqual(entries.slice(male+1,male+3).map(x=>x[1]),['september_participation_rate','game_points']);assert(entries[male+1][2].includes('disabled'));
  assert.deepEqual(entries.slice(1,3).map(x=>x[1]),['school_name','promotion_designation']);
  assert.equal(entries.filter(x=>!x[2].includes('disabled')).length,11);
 }
 assert.equal(entries[0][1],'address');
 assert.equal(entries[1][1],'school_name');
 assert(!entries.find(x=>x[1]==='like_count')[2].includes('disabled'));
 assert.equal(entries.find(x=>x[1]==='beagu_percentile_2026')[2].includes('disabled'),p==='search.html');assert(entries.find(x=>x[1]==='housing_price_won')[2].includes('disabled'));
 assert(!entries.some(x=>x[1]==='beagu_percentile_2025'));
 assert(entries.some(x=>x[1]==='game_points'));
}
assert.match(api,/if\(sort==='housing_price_won'&&Number\(session\.access_level\)<2\)/);
assert.match(api,/if\(body\.action==='ranked_schools'\)\{\s*if\(Number\(session\.access_level\)<1\)/);assert.match(api,/p_sort:sort,p_direction:direction,p_page:pagination,p_level:tier/);
if(releaseContract.hasFeature('boundedSchoolReads',JSON.parse(read('release-info.json')).version)){
 const admission=read('supabase/functions/_shared/read-admission-v12602.mjs');
 assert.match(admission,/isLevelReadAction=action=>\['public_school_basics_2026','public_school_like_search','school_like_state',/);
 const protectedActions=admission.match(/isProtectedLevelReadAction=action=>\[([^\]]+)\]/)?.[1];
 assert.ok(protectedActions);
 for(const action of ['public_school_basics_2026','public_school_like_search','school_like_state'])assert.ok(!protectedActions.includes("'"+action+"'"));
 assert.match(api,/if\(isLevelReadAction\(body\.action\)\)\{\s*releaseRead=await readAdmission\.acquire\(req\.signal\)/);
}else assert.match(api,/\['public_school_basics_2026','public_school_like_search','school_like_state'\]/);
const publicRank=api.slice(api.indexOf("if(body.action==='public_school_like_search')"),api.indexOf("if(body.action==='public_school_basics_2026')"));
assert(!publicRank.includes('check(req)'));assert.match(publicRank,/admin\.rpc\('beagu_school_like_search_v1'/);
assert.match(src,/search:args=>call\('public_school_like_search',args,''\)/);
assert.match(api,/admin\.rpc\('beagu_school_percentile_rank_v12306'/);
assert.match(read('js/level-search.js'),/sort==='game_points'\|\|/);
assert.match(read('js/level-search.js'),/sortAllowed\(\$\('regionSort'\)\.value,viewerTier\)/);
const rankSql=read('supabase/sql/v12306-school-percentile-rank-approval-only.sql');
assert.match(rankSql,/SECURITY INVOKER SET search_path=''/);
assert.match(rankSql,/FROM PUBLIC,anon,authenticated/);
assert.match(rankSql,/TO service_role/);
assert.match(rankSql,/NULLS LAST[\s\S]*LIMIT 20 OFFSET/);
assert.match(rankSql,/survey_year BETWEEN 2023 AND 2025/);
assert.match(rankSql,/beagu_2026_civic_publication_hold/);
assert.match(rankSql,/beagu_2026_percentile_v13_decisions/);
assert.match(read('js/school-search-card-v1.js'),/if\(heart\)right.append\(heart\);right.append\(views\)/);
assert.match(read('school-report.html'),/class="school-count-pair"><span id="reportSchoolLikes"[^>]*><\/span><span id="reportSchoolViews"/);
assert.match(read('styles/school-likes-v1.css'),/flex-direction:row;flex-wrap:nowrap/);
console.log('PASS school-like contract');

// Simulate touch/click on locked cards, independent of hover media detection.
{
 const {runInNewContext}=await import('node:vm');
 let notice,level=0,writes=0,liked=false,buttons=[];
 function element(tag){return {tag,dataset:{},attrs:{},children:[],hidden:false,disabled:false,title:'',setAttribute(k,v){this.attrs[k]=v},getAttribute(k){return this.attrs[k]},closest(){return null},replaceChildren(...a){this.children=a},append(...a){this.children.push(...a)},querySelector(sel){return this.children.find(x=>'.'+x.className===sel)},addEventListener(k,fn){this[k]=fn}}}
 const doc={addEventListener(){},createElement:element,createTextNode:s=>({textContent:s}),body:{append(n){notice=n}},getElementById(id){return id==='beaguLevelState'?{dataset:{level}}:notice},querySelectorAll(){return buttons}};
 const win={addEventListener(){},matchMedia(){return {matches:false}}};
 runInNewContext(src,{document:doc,window:win,AbortController,localStorage:{getItem(){return level?'a'.repeat(64):''}},fetch:async(_u,o)=>{
  const x=JSON.parse(o.body);
  if(x.action==='school_like_set'){
   assert.ok(level>0);assert.equal(x.day,'2026-12-15');assert.equal(typeof x.liked,'boolean');
   writes++;liked=x.liked;
  }
  return {ok:true,json:async()=>({day:'2026-12-15',canLike:level>0,schools:[{school_id:'1234567',likes:liked?1:0,liked}]})};
 },setTimeout:()=>1,clearTimeout:()=>{}});
 const click=b=>b.click({preventDefault(){},stopPropagation(){}});
 const b=win.BeaguSchoolLikes.create('1234567');buttons=[b];
 await win.BeaguSchoolLikes.refreshCards(doc);await click(b);
 assert.equal(notice.children[0].textContent,'하트는 레벨 1부터 이용할 수 있습니다.');
 assert.equal(notice.children[1].href,'/go/survey/');assert.equal(writes,0);
 for(level of [1,2,3]){
  await win.BeaguSchoolLikes.refreshCards(doc);
  await Promise.all([click(b),click(b)]);assert.equal(b.getAttribute('aria-pressed'),'true');assert.equal(b.disabled,false);
  await click(b);assert.equal(b.getAttribute('aria-pressed'),'false');
 }
 assert.equal(writes,6);
 console.log('PASS locked touch guidance and server-gated daily hearts for Lv1, Lv2 and Lv3');
}
