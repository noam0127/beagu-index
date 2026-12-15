'use strict';
require('../js/beagu-honor-core-v12310.js');
const assert=require('node:assert/strict'),H=require('../js/beagu-region-honor-v1.js');
let n=0;const check=(v,msg)=>{assert.ok(v,msg);n++;};
for(const [p,t,g] of [[0,100,'sprout'],[19,100,'sprout'],[20,100,'certificate'],[39,100,'certificate'],[40,100,'bronze'],[59,100,'bronze'],[60,100,'silver'],[79,100,'silver'],[80,100,'gold'],[100,100,'gold'],[1,3,'certificate'],[799,1000,'silver']])check(H.grade(p,t)?.medal.key===g,'boundary '+p+'/'+t);
for(const [p,t] of [[0,0],[-1,10],[11,10],[NaN,10],[1.5,10],[1,Infinity]])check(H.grade(p,t)===null,'invalid grade');
check(H.grade(185,250).remaining===15,'next threshold');check(H.grade(1,3).remaining===1,'ceil');check(H.grade(100,100).next===null,'gold');
const d=new Map([['A000001',{id:'A000001',region:'부산',office:'동래교육지원청'}],['A000002',{id:'A000002',region:'부산',office:'동래교육지원청'}],['A000003',{id:'A000003',region:'부산',office:'서부교육지원청'}],['A000004',{id:'A000004',region:'경남',office:'창원교육지원청(마산센터)'}],['A000005',{id:'A000005',region:'경남',office:'창원교육지원청(진해센터)'}],['A000006',{id:'A000006',region:'해외',office:''}]]);
const p={A000001:[2023,2024,2025,2026],A000002:[],A000003:[2025],A000004:[2026],A000005:[]};
const read=id=>({complete:true,years:p[id]});
const m=H.build(d,read),b=m.get(H.key('부산')),o=m.get(H.key('부산','동래교육지원청')),c=m.get(H.key('경남','창원교육지원청'));
check(m.size===6,'scope count including national');check(m.get('national').total===5&&m.get('national').participating===3,'national counts domestic schools once');check(b.total===3&&b.participating===2,'province unique');check(b.annual[2025]===2&&b.annual[2026]===1,'annual');check(o.total===2&&o.participating===1,'office unique');check(c.total===2&&c.participating===1,'canonical changwon');
check(!('points' in b)&&!('trophies' in b),'no points or trophies');
check(H.build(d,id=>({...read(id),complete:false}))===null,'incomplete');check(H.build(d,id=>({...read(id),years:[2026,2026]}))===null,'duplicate years');check(H.build(d,id=>({...read(id),years:[2027]}))===null,'unknown year');check(H.build(new Map(),read)===null,'empty');
check(H.hallHref('national')==='region-honor-hall.html?scope=national','national route');check(decodeURIComponent(H.hallHref('office',o.id).split('&id=')[1])===o.id,'route');check(H.detailHref(o.id).includes(encodeURIComponent(o.id)),'detail link');
console.log('DEV-0777 '+n+' assertions PASS');

// Real versioned public directory/history; 2026 is a deliberately synthetic
// complete empty-year fixture, NOT a current participation certificate or award.
const fs=require('node:fs'),C=require('../js/personal-discovery-v1.js');
const directory=C.directoryIndex(JSON.parse(fs.readFileSync('data/public-compare-school-directory-v1.json','utf8')));
const history=JSON.parse(fs.readFileSync('data/public-2023-2025-school-records-v2.json','utf8')).schoolIdsByYear;
const historySets=new Map(Object.entries(history).map(([y,ids])=>[Number(y),new Set(ids)]));
const sample=H.build(directory,id=>({complete:true,years:[...historySets].filter(([,ids])=>ids.has(id)).map(([y])=>y)}));
const provinces=[...sample.values()].filter(r=>r.kind==='province'),offices=[...sample.values()].filter(r=>r.kind==='office');
check(provinces.length===17,'all 17 provinces');check(sample.get('national').total===provinces.reduce((sum,r)=>sum+r.total,0),'national denominator once');check(offices.length>150,'office coverage');
check(provinces.reduce((sum,r)=>sum+r.total,0)===[...directory.values()].filter(s=>s.region&&s.region!=='재외한국학교').length,'domestic denominator');
for(const r of sample.values()){
 check(r.total>=r.participating&&r.participating>=0,'valid counts');
 check(H.grade(r.participating,r.total).medal.key===r.medal.key,'stable grade');
 check(r.annual[2026]===0,'synthetic year only');
}
check(H.build(directory,id=>({complete:false,years:[...historySets].filter(([,ids])=>ids.has(id)).map(([y])=>y)}))===null,'real historical only fails closed');
console.log('DEV-0777 total '+n+' assertions PASS with versioned directory and synthetic 2026 fixture');
