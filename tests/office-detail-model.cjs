// 교육지원청 상세 통일 모델 검증 — 후보 통합 시 tests/로 이동
const assert=require('node:assert');
const api=require('../js/region-personal-feed-v1.js');
const dir=new Map([
 ['1111111',{id:'1111111',name:'가온초등학교',region:'경남',office:'창원교육지원청'}],
 ['2222222',{id:'2222222',name:'나래초등학교',region:'경남',office:'창원교육지원청'}],
 ['3333333',{id:'3333333',name:'다솜초등학교',region:'경남',office:'김해교육지원청'}],
 ['4444444',{id:'4444444',name:'라온초등학교',region:'부산',office:'해운대교육지원청'}],
 ['5555555',{id:'5555555',name:'마루초등학교',region:'경남',office:''}],
]);
const hist=new Map([['1111111',{percentiles:[60,null,null]}],['3333333',{percentiles:[70,72,null]}]]);
let n=0;const eq=(a,b,m)=>{assert.deepStrictEqual(a,b,m);n++;};
eq(api.scopedSchools(dir,{kind:'office',region:'경남',office:'창원교육지원청'}).map(s=>s.id),['1111111','2222222'],'office scope');
eq(api.scopedSchools(dir,{kind:'province',region:'경남'}).length,4,'province scope incl. no-office');
eq(api.scopedSchools(dir,{kind:'national'}).length,5,'national scope');
eq(api.officesOf(dir,'경남',hist),[
 {office:'김해교육지원청',count:1,mean:null,valid:1},
 {office:'창원교육지원청',count:2,mean:null,valid:1}],'offices, mean gated at 5 valid');
eq(api.detailTabsFor({kind:'province'}).map(t=>t[0]),['schools','offices','analysis'],'province tabs');
eq(api.detailTabsFor({kind:'office'}).map(t=>t[0]),['schools','analysis'],'office tabs');
eq(api.breadcrumbParts({kind:'office',id:'x',region:'경남',office:'창원교육지원청'}).map(p=>p.label),
 ['대한민국','경남교육청','창원교육지원청'],'breadcrumb office');
eq(api.breadcrumbParts({kind:'province',id:'y',region:'경남'}).map(p=>p.label),
 ['대한민국','경남교육청'],'breadcrumb province');
// 정렬: 자료 없음 마지막 양방향 + 학생 수 단위 명 제거
const basics=new Map([['1111111',{student_count:300}],['2222222',{}],['3333333',{student_count:540}]]);
const rows=api.aggregateSortRows(api.scopedSchools(dir,{kind:'province',region:'경남'}),basics,hist,1,'student_count','desc');
eq(rows.rows.map(r=>r.school.id),['3333333','1111111','2222222','5555555'],'students desc null last');
eq(rows.def[3],'','student_count unit drops 명');
// 게임포인트 총점: 완전한 집계만 표시, 부분·불일치·이상값은 null
eq(api.regionPointsTotal({total_points:12345,school_count:2},2),12345,'region points total');
eq(api.regionPointsTotal({total_points:'0',school_count:2},2),0,'region points zero is valid');
eq(api.regionPointsTotal({total_points:12345,school_count:1},2),null,'partial aggregate hidden');
eq(api.regionPointsTotal({total_points:-1,school_count:2},2),null,'negative total hidden');
eq(api.regionPointsTotal({total_points:1.5,school_count:2},2),null,'fractional total hidden');
eq(api.regionPointsTotal(null,2),null,'missing row hidden');
// The office list follows the official jurisdiction, independently of school counts.
const roster=require('../js/beagu-office-roster-v1.js');
const {regionKey}=require('../js/personal-discovery-v1.js');
const sample=new Map(dir);
sample.set('6666666',{id:'6666666',name:'검증초',region:'경남',office:'창원교육지원청(마산센터)'});
sample.set('7777777',{id:'7777777',name:'검증초',region:'경남',office:'창원교육지원청(진해센터)'});
sample.set('8888888',{id:'8888888',name:'검증초',region:'경남',office:'부산광역시동래교육지원청'});
sample.set('9999999',{id:'9999999',name:'검증초',region:'부산',office:'교육부'});
const official=api.officesOf(sample,'경남',hist,roster);
eq(official.length,18,'all offices including zero');
eq(official.filter(o=>o.count===0).length,16,'zero-school offices');
eq(official.find(o=>o.office==='창원교육지원청').count,4,'two service centers, one support office');
eq(official.reduce((n,o)=>n+o.count,0),5,'cross-border and unassigned schools are not counted');
eq(api.officesOf(sample,'부산',hist,roster).length,5,'no ministry office');
eq(api.officesOf(sample,'세종',hist,roster).length,0,'no subordinate Sejong office');
const scoped=api.model({directory:sample,roster,level:0});
eq(scoped.profiles.get(regionKey('경남',official.find(o=>!o.count).office)).count,0,'navigable zero-school office');
eq(scoped.profiles.get(regionKey('경남','창원교육지원청')).count,4,'detail and roster agree');
eq(scoped.profiles.has(regionKey('경남','부산광역시동래교육지원청')),false,'unrelated office not opened');
eq(new Set(roster.byProvinceCode('7140000').map(o=>o.officeCode)).size,24,'joint jurisdiction, two service areas');
eq(api.detailTabsFor({kind:'national'}).map(t=>t[0]),['schools','provinces','offices','analysis'],'national tabs');
const provinces=api.nationalRows(scoped.profiles,'provinces',roster);
const offices=api.nationalRows(scoped.profiles,'offices',roster);
eq(provinces.map(r=>[r.region,r.count]),[['경남',7],['부산',2]],'distinct provincial profiles, including unassigned');
eq(offices.length,23,'18 and 5 official offices, including empty ones');
eq(new Set(offices.map(r=>r.id)).size,23,'no duplicate links');
eq(offices.reduce((n,o)=>n+o.count,0),5,'unmatched or unrelated offices not linked');
eq(offices.every(o=>o.mean===null&&o.label.startsWith(o.region+' · ')),true,'Lv.0 keeps scope and disambiguated names');
console.log('PASS',n+'/'+n);
