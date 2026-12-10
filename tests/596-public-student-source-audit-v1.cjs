'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {auditPublicStudentCounts}=require('../scripts/596-public-student-source-audit-v1.cjs');
const create=require('../js/public-metric-drilldown-v1.js');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const directory=read('data/public-compare-school-directory-v1.json'),basics=read('data/public-school-basics-2026-v1.json'),history=read('data/public-lv0-percentiles-v1.2.json'),admin=read('data/public-school-address-groups-v1.json');
// Independent official Gangneung office published table, 2026-04-01 edition;
// inspected 2026-12-10. Public names and student counts only, no contacts.
// The two individual Schoolinfo pages below conflict with the office table;
// do not replace existing numbers or treat the conflict as resolved.
const reference={year:2026,as_of:'2026-04-01',source_url:'https://scm.gwe.go.kr/sub/info.do?m=080503&s=gwgned',total_schools:37,total_students:7554,rows:[
 ['강동초등학교',49],['강릉초등학교',346],['경포대초등학교',45],['경포초등학교',295],['교동초등학교',355],['구정초등학교',72],['금광초등학교',44],['남강초등학교',108],['남산초등학교',399],['노암초등학교',199],['동명초등학교',347],['명주초등학교',474],['모산초등학교',63],['사천초등학교',33],['성덕초등학교',452],['성산초등학교',45],['송양초등학교',75],['숲실초등학교',53],['신영초등학교',34],['신왕초등학교',47],['연곡초등학교',106],['영동초등학교',405],['옥계초등학교',40],['옥계초등학교금진분교장',4],['옥천초등학교',116],['운산초등학교',30],['왕산초등학교',70],['운양초등학교',58],['유천초등학교',901],['율곡초등학교',850],['정동초등학교',42],['주문진초등학교',233],['주영초등학교',80],['중앙초등학교',607],['초당초등학교',170],['포남초등학교',103],['한솔초등학교',204]
]};
const independentSchoolinfo=[
 {id:'7832067',name:'왕산초등학교',students:30,url:'https://www.schoolinfo.go.kr/ei/ss/Pneiss_b01_s0.do?SHL_IDF_CD=3d05669e-aa8a-41e9-8906-a95881d697bd'},
 {id:'7832068',name:'운산초등학교',students:70,url:'https://www.schoolinfo.go.kr/ei/ss/Pneiss_b01_s0.do?SHL_IDF_CD=c7984e5d-b07f-4e03-bc7c-32f84ebceb27'}
];
const province='강원',office='강원특별자치도강릉교육지원청',input={directory,basics,province,office,reference};
const audit=auditPublicStudentCounts(input);
assert.equal(audit.status,'REVIEW_REQUIRED');
assert.equal(audit.local_schools,37);assert.equal(audit.reference_schools,37);assert.equal(audit.matched_names,37);
assert.equal(audit.valid,37);assert.equal(audit.matching,35);assert.equal(audit.local_students,7554);assert.equal(audit.reference_students,7554);
assert.equal(audit.local_mean,7554/37);assert.equal(audit.reference_mean,7554/37);
assert.deepEqual(audit.onlyLocal,[]);assert.deepEqual(audit.onlyReference,[]);assert.deepEqual(audit.missingValues,[]);
assert.equal(audit.mismatches.length,2);
assert.equal(audit.comparison_enabled,false);assert.equal(audit.source_authenticated,false);
const index=create(directory,basics,history,admin);
for(const source of independentSchoolinfo){
 const mismatch=audit.mismatches.find(r=>r.id===source.id);
 assert.equal(mismatch.name,source.name);assert.equal(mismatch.local,source.students);assert.notEqual(mismatch.reference,source.students);assert.equal(index.value(source.id,'student_count',2026),source.students);
}
assert.equal(index.value('7832070','student_count',2026),901);
for(const scope of [{level:'school',province,office},{kind:'admin',level:'school',province:'강원특별자치도',district:'강릉시'}]){
 const data=index.list({metric:'student_count',year:2026,...scope});
 assert.equal(data.total,37);assert.equal(data.valid,37);assert.equal(data.mean,7554/37);assert.equal(data.rows.find(r=>r.key==='7832070').mean,901);
}
const swap=reference.rows.map(r=>[r[0],r[0]==='왕산초등학교'?30:r[0]==='운산초등학교'?70:r[1]]);
assert.equal(auditPublicStudentCounts({...input,reference:{...reference,rows:swap}}).status,'EXACT_SCOPED_NAME_AND_VALUE_MATCH');
const changed=reference.rows.map(r=>[r[0]==='유천초등학교'?'다른학교':r[0],r[1]]);
assert.equal(auditPublicStudentCounts({...input,reference:{...reference,rows:changed}}).onlyReference[0],'다른학교');
assert.throws(()=>auditPublicStudentCounts({...input,reference:{...reference,total_students:7555}}),/REFERENCE_TOTAL_MISMATCH/);
assert.throws(()=>auditPublicStudentCounts({...input,reference:{...reference,as_of:'2026-02-30'}}),/INVALID_AUDIT_INPUT/);
assert.throws(()=>auditPublicStudentCounts({...input,reference:{...reference,rows:[...reference.rows.slice(0,-1),reference.rows[0]]}}),/INVALID_REFERENCE_ROW/);
assert.throws(()=>auditPublicStudentCounts({...input,directory:{...directory,rows:[...directory.rows,['ZZZZZZZ','유천초등학교',province,office,'공립']],count:directory.count+1}}),/AMBIGUOUS_SCOPED_NAME/);
assert.throws(()=>auditPublicStudentCounts({...input,basics:{...basics,rows:[...basics.rows,['ZZZZZZZ',1,1,0,0]]}}),/INVALID_BASIC_ROW/);
assert.throws(()=>auditPublicStudentCounts({...input,province:'미확인'}),/EMPTY_SCOPE/);
const missing=auditPublicStudentCounts({...input,basics:{...basics,rows:basics.rows.filter(r=>r[0]!=='7832070')}});
assert.equal(missing.valid,36);assert.equal(missing.missingValues[0].id,'7832070');assert.equal(missing.status,'REVIEW_REQUIRED');
console.log('PASS #596 official Gangneung source reconciliation (review-only, two source conflicts retained)');
