// DEV-0713: server-only adapter to existing authenticated level-api percentiles.
// No survey rows, percentile, profile contacts, unverified source years or model calls.
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const exact=(v,keys)=>obj(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const school=id=>typeof id==='string'&&/^[A-Z0-9]{7}$/.test(id);
const count=(v,max)=>Number.isSafeInteger(v)&&v>=0&&v<=max?v:null;
const pct=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=100?v:null;
export function validSchoolEvidenceQuery(q){return exact(q,['source','schoolId'])&&['schoolBasicStats','schoolExtended'].includes(q.source)&&school(q.schoolId)}
export function schoolApiRequest(q){
 if(!validSchoolEvidenceQuery(q))throw Error('school query');
 return q.source==='schoolBasicStats'?{action:'percentiles',schoolIds:[q.schoolId],viewLevel:1}:{action:'percentiles',schoolIds:[q.schoolId],viewLevel:2,includeSeptemberParticipation2023:true};
}
export function validSchoolApiRequest(b){
 if(!obj(b)||b.action!=='percentiles'||!Array.isArray(b.schoolIds)||b.schoolIds.length!==1||!school(b.schoolIds[0]))return false;
 return b.viewLevel===1?exact(b,['action','schoolIds','viewLevel']):b.viewLevel===2&&b.includeSeptemberParticipation2023===true&&exact(b,['action','schoolIds','viewLevel','includeSeptemberParticipation2023']);
}
function single(map,id){
 if(!obj(map)||Object.keys(map).some(k=>k!==id))throw Error('school binding');
 return Object.hasOwn(map,id)?map[id]:null;
}
const metric=(key,label,value,unit,year,sample)=>({key,label,value,unit,year,sample,status:value===null?'not_available':'verified_projection'});
const officialSample='학교 공식 공시 집계이며 교원 설문 표본이 아님';
export function projectSchoolEvidence(q,data){
 if(!validSchoolEvidenceQuery(q)||!obj(data)||Object.hasOwn(data,'error'))throw Error('school evidence unavailable');
 const id=q.schoolId;
 if(q.source==='schoolExtended'){
  if(data.septemberParticipationStatus!=='OK')throw Error('school evidence unavailable');
  return {source:q.source,schoolId:id,provenance:'beagu-level-api:percentiles:approved-september-participation',metrics:[
   metric('september_participation_rate','2023년 9·4 참여율',pct(single(data.septemberParticipationRate2023,id)),'%',2023,'공식 승인 자료의 분모·응답수는 기존 API에서 제공하지 않음. 추정 금지.')
  ],scope:'Lv2 기존 승인 항목만. 공시가격은 출처 연도 확인 전 미연동. 학교 순위·근무 적합성 추론 금지.'};
 }
 if(data.official2026_status!=='OK')throw Error('school evidence unavailable');
 const p=single(data.official2026,id);
 if(p!==null&&(!obj(p)||p.source_year!==2026))throw Error('school evidence year');
 const students=count(p?.student_count,100000);
 const teacher=count(p?.teacher_total,10000),male=count(p?.male_teachers,10000),female=count(p?.female_teachers,10000),second=count(p?.second_grade_teachers,10000);
 const certified=p?.teacher_source_status==='MATCHED'&&p?.ratio_basis==='ELEMENTARY_TEACHER_CERTIFIED'&&teacher!==null&&male!==null&&female!==null&&male+female===teacher;
 const ratio=(v,reported)=>certified&&teacher>0&&v!==null&&v<=teacher&&pct(reported)===Math.round(v*10000/teacher)/100?reported:null;
 return {source:q.source,schoolId:id,provenance:'beagu-level-api:percentiles:official-school-profile-2026',metrics:[
  metric('students','학생 수',students,'명',2026,officialSample),
  metric('teachers','교원 수',certified?teacher:null,'명',2026,officialSample),
  metric('male_teacher_ratio','남교사 비율',ratio(male,p?.male_teacher_ratio),'%',2026,officialSample),
  metric('second_grade_teacher_ratio','2급 정교사 비율',ratio(second,p?.second_grade_teacher_ratio),'%',2026,officialSample)
 ],scope:'학교알리미 기반 승인 학교정보. 조사 응답수·학교 순위·교직문화 점수 아님.'};
}
