import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
import releaseContract from './helpers/release-contract.cjs';
const read=p=>readFileSync(p,'utf8'),src=read('js/school-likes-v1.js'),api=read('supabase/functions/beagu-level-api/index.ts'),sql=read('supabase/school-likes-v1.sql');
new Script(src);
assert.match(sql,/primary key\(school_id,visitor_id\)/);
assert.match(sql,/on conflict\(school_id,visitor_id\) do nothing/);
assert.match(sql,/s\.access_level=2 and s\.identity_campaign='2026'/);
assert.match(sql,/beagu_has_earned_challenge_visitor\(s\.identity_visitor_id\) is true/);
assert.match(api,/p_digest:digest/);
assert.match(src,/g!==epoch\|\|t!==token\(\)/);
for(const p of ['search.html','search-lv1.html','school-report.html'])assert.match(read(p),/js\/school-likes-v1.js/);
// Public sorting and aggregate counts are available at every tier; adding likes remains Lv2 only.
for(const p of ['search.html','search-lv1.html']){
 const html=read(p),menu=html.match(/<select id="(?:publicSort|regionSort)"[^>]*>([\s\S]*?)<\/select>/)[1];
 const entries=[...menu.matchAll(/<option value="([^"]+)"([^>]*)>([^<]*)<\/option>/g)];
 assert.equal(entries.length,13);
 const male=entries.findIndex(x=>x[1]==='male_teacher_ratio');assert.deepEqual(entries.slice(male+1,male+3).map(x=>x[1]),['september_participation_rate','promotion_designation']);assert(entries.slice(male+1,male+3).every(x=>x[2].includes('disabled')));
 assert.equal(entries[0][1],'address');
 assert.equal(entries[1][1],'school_name');
 assert.equal(entries.filter(x=>!x[2].includes('disabled')).length,p==='search.html'?3:10);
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
 let notice,level='0',writes=0,reads=0,buttons=[];
 function element(tag){return {tag,dataset:{},attrs:{},children:[],hidden:false,disabled:false,title:'',setAttribute(k,v){this.attrs[k]=v},getAttribute(k){return this.attrs[k]},append(...a){this.children.push(...a)},querySelector(sel){return this.children.find(x=>'.'+x.className===sel)},addEventListener(k,fn){this[k]=fn}}}
 const doc={addEventListener(){},createElement:element,body:{append(n){notice=n}},getElementById(id){return id==='beaguLevelState'?{dataset:{level}}:notice},querySelectorAll(){return buttons}};
 const win={addEventListener(){},matchMedia(){return {matches:false}}};
 runInNewContext(src,{document:doc,window:win,localStorage:{getItem(){return 'test'}},fetch:async(_u,o)=>{const x=JSON.parse(o.body);if(x.action==='school_like_add')writes++;else reads++;return {ok:true,json:async()=>({canLike:level==='2',schools:[{school_id:'1234567',likes:writes,liked:writes>0}]})}},setTimeout:()=>1,clearTimeout:()=>{}});
 const click=b=>b.click({preventDefault(){},stopPropagation(){}});
 const b=win.BeaguSchoolLikes.create('1234567');buttons=[b];
 for(level of ['0','1']){await win.BeaguSchoolLikes.refreshCards(doc);assert.equal(b.disabled,false);assert.equal(b.getAttribute('aria-disabled'),'false');await click(b);assert.equal(notice.textContent,'레벨 2부터 좋아요를 누를 수 있어요.');assert.equal(notice.hidden,false);assert.equal(writes,0);}
 level='2';await win.BeaguSchoolLikes.refreshCards(doc);await click(b);assert.equal(writes,1);assert.equal(b.getAttribute('aria-pressed'),'true');await click(b);assert.equal(writes,1);
 console.log('PASS locked touch guidance and server-gated Lv2 likes');
}
