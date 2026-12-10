'use strict';
const assert=require('node:assert/strict'),C=require('../js/personal-discovery-v1.js'),M=require('../js/region-personal-feed-v1.js');
const now=Date.UTC(2026,11,10),id=i=>String(7000000+i);
const rows=Array.from({length:18},(_,i)=>[id(i),'학교'+i,i<6?'부산':i<12?'강원':i<16?'충북':'재외한국학교',i<6?'부산광역시동래교육지원청':i<12?'강원특별자치도강릉교육지원청':i<15?'충청북도충주교육지원청':i===15?'교육부':'일본','공립']);
const directory=C.directoryIndex({schema_version:2,source:'public.schools',generated_at:'2026-12-10',count:rows.length,rows});
const basics=new Map(rows.slice(0,16).map((r,i)=>[r[0],{student_count:i===0?0:100+i,teacher_total:5,male_teacher_ratio:0,second_grade_teacher_ratio:20}]));
const historyIndex=new Map(rows.map(r=>[r[0],{percentiles:[20,40,60]}])),history=C.addHistory(null,'schools',id(0),now);
const input={directory,basics,historyIndex,history,seed:'test',now};
const p=M.compute({...input,level:0}),q=M.compute({...input,level:1});
let n=0;const check=(v,m)=>{assert.ok(v,m);n++;};
check(p.length>0,'feed exists');check(new Set(p.map(r=>r.id)).size===p.length,'no duplicates');check(!p.some(r=>r.office==='교육부'),'non-navigable excluded');check(p.every(r=>r.mean===null&&!r.reason.includes('배구지수')),'Lv0 historical unavailable');check(q.some(r=>r.mean===40),'authorized historical mean');check(p.some(r=>r.region==='재외한국학교'&&r.office==='일본'),'country supported');check(p.filter(r=>r.region==='재외한국학교').every(r=>r.facts.student_count.value===null),'missing not zero');check(p.find(r=>r.region==='부산'&&!r.office).facts.male_teacher_ratio.value===0,'valid zero');check(M.compute({...input,level:0}).map(r=>r.id).join()===p.map(r=>r.id).join(),'deterministic');check(M.filtered(p,'office').every(r=>M.group(r)==='office'),'office filter');check(M.filtered(p,'province').every(r=>M.group(r)==='province'),'province filter');check(M.filtered(p,'culture').length===0,'culture filter level0');check(M.compute({...input,history:{...history,paused:true},level:1}).every(r=>r.score===0),'pause clears preference');check(M.navigable({region:'경남',office:'창원교육지원청(마산센터)'}),'existing special search key');check(!M.navigable({region:'재외한국학교',office:'없는 국가'}),'unknown country excluded');check(!M.navigable({region:'서울',office:'교육부'}),'education ministry is not office');console.log('PASS region feed model: '+n+' checks');

const fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const ui=read('js/region-personal-feed-v1.js'),css=read('styles/region-personal-feed-v1.css');
assert.ok(!/leaderIndex|public-region-leaders|교육감|교육장|전국\s*순위|지역\s*순위/.test(ui),'excluded person names and regional ranks');
assert.ok(!css.includes('region-feed-feed-'),'no doubled prefix');
for(const c of ['header','settings','filters','grid','card','card-title','reason','fact-n','years','note','status','more','return'])assert.ok(css.includes('.region-feed-'+c),'style '+c);
for(const p of ['search.html','search-lv1.html']){
 const s=read(p);
 assert.ok(s.includes('id="beaguRegionPersonalFeed"')&&!s.includes('id="beaguRegionInterest"')&&!s.includes('id="beaguHomeNoticeBody"'),'regional notice and old ranking removed');
 assert.ok(s.includes('id="beaguInterest"')&&s.includes('id="results"')&&s.includes('js/beagu-regional-stories-v2.js'),'school and region stories preserved');
}
console.log('PASS regional feed scope and CSS contract: 19 checks');
