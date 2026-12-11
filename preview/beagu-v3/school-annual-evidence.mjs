// DEV-0713: approved official historical facts + 2026 official profile.
// Survey values without a released sample count are deliberately not projected.
// No raw answers, modes, question IDs, demographics, ranking or school recommendation.
import {projectSchoolEvidence,schoolApiRequest} from './school-evidence.mjs';
const exact=(o,ks)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
const idOk=id=>typeof id==='string'&&/^[A-Z0-9]{7}$/.test(id);
const years=[2023,2024,2025,2026];
const specs=Object.freeze({
 students:['학생 수','명',100000,true],
 teachers:['교원 수','명',10000,true],
 classes:['학급 수','개',10000,true],
 students_per_class:['학급당 학생 수','명',1000,false]
});
export function validAnnualQuery(q){
 return exact(q,['source','schoolIds'])&&q.source==='schoolAnnual'&&Array.isArray(q.schoolIds)&&q.schoolIds.length>=1&&q.schoolIds.length<=2&&q.schoolIds.every(idOk)&&new Set(q.schoolIds).size===q.schoolIds.length;
}
export function historyRequest(id){
 if(!idOk(id))throw Error('history school');
 return {schoolId:id,viewLevel:1,scope:'history'};
}
export function validHistoryRequest(b){
 return exact(b,['schoolId','viewLevel','scope'])&&idOk(b.schoolId)&&b.viewLevel===1&&b.scope==='history';
}
function parseMetric(key,value){
 const [,unit,max,integer]=specs[key];
 if(typeof value!=='string'||!value.endsWith(unit))return null;
 const raw=value.slice(0,-unit.length);
 if(!/^(?:0|[1-9]\d{0,5}|[1-9]\d{0,2}(?:,\d{3}){1,2})(?:\.\d{1,2})?$/.test(raw))return null;
 const n=Number(raw.replace(/,/g,''));
 return Number.isFinite(n)&&n>=0&&n<=max&&(!integer||Number.isSafeInteger(n))?n:null;
}
export function projectAnnualEvidence(id,history,current){
 if(!idOk(id)||!history||typeof history!=='object'||Array.isArray(history)||Object.hasOwn(history,'error')||history.school_id!==id||history.level!==1||history.scope!=='history'||history.historyStatus!=='OK'||!Array.isArray(history.rows)||history.rows.length>200||!Array.isArray(history.participationYears)||history.participationYears.some(y=>y!==2025)||new Set(history.participationYears).size!==history.participationYears.length)throw Error('history evidence unavailable');
 const byYear=new Map(years.map(y=>[y,{year:y,participation: y===2025&&history.participationYears.includes(2025)?'confirmed':'not_verified',surveySample:null,surveyStatus:'sample_not_released',officialFacts:[]}]));
 const seen=new Set();
 for(const row of history.rows){
  if(!row||row.access_level!==1||![2024,2025].includes(row.year)||!Array.isArray(row.summary?.metrics))continue;
  if(row.summary.metrics.length>1000)throw Error('history evidence bound');
  for(const m of row.summary.metrics){
   if(!m||m.group!=='편집본 공식 학교정보'||!Object.hasOwn(specs,m.factKey))continue;
   const y=m.referenceYear,key=m.factKey;
   if(!Number.isInteger(y)||y<2023||y>row.year)continue;
   // The legacy history formatter uses Number(fact_value); null can become 0.
   // Do not interpret an ambiguous historical zero as an observed fact.
   const value=parseMetric(key,m.value);if(value===null||value===0)continue;
   const unique=row.year+':'+key;
   if(seen.has(unique))throw Error('ambiguous historical fact');
   seen.add(unique);
   byYear.get(row.year).officialFacts.push({key,label:specs[key][0],value,unit:specs[key][1],referenceYear:y,provenance:'beagu-level-api:history:approved-official-facts',sample:'공식 학교정보 집계이며 교원 설문 표본이 아님'});
  }
 }
 const p=projectSchoolEvidence({source:'schoolBasicStats',schoolId:id},current);
 for(const m of p.metrics){
  if(m.value===null||!['students','teachers'].includes(m.key))continue;
  byYear.get(2026).officialFacts.push({key:m.key,label:m.label,value:m.value,unit:m.unit,referenceYear:m.year,provenance:p.provenance,sample:m.sample});
 }
 return {schoolId:id,years:[...byYear.values()]};
}
export function compareAnnualEvidence(schools){
 if(!Array.isArray(schools)||schools.length<1||schools.length>2||new Set(schools.map(s=>s.schoolId)).size!==schools.length)throw Error('comparison evidence');
 const comparable=[];
 if(schools.length===2){
  for(const a of schools[0].years){
   const b=schools[1].years.find(y=>y.year===a.year);
   for(const x of a.officialFacts){
    const y=b?.officialFacts.find(f=>f.key===x.key&&f.referenceYear===x.referenceYear&&f.unit===x.unit&&f.provenance===x.provenance);
    if(y)comparable.push({year:a.year,referenceYear:x.referenceYear,key:x.key,unit:x.unit,values:[{schoolId:schools[0].schoolId,value:x.value},{schoolId:schools[1].schoolId,value:y.value}],provenance:x.provenance,sample:x.sample});
   }
  }
 }
 return {source:'schoolAnnual',schools,comparable,scope:'2023~2026 학교 공식자료 및 확인된 2025 참여 여부. 설문 응답수 미제공으로 조사 수치·문항·순위 제외. 동일 자료연도·출처·단위만 병렬 비교하며 조사연도와 공시연도는 구분. 미확인은 미참여가 아님.'};
}
// Fixed sequence; the caller rechecks its live gate immediately before and after each read.
export async function readAnnualEvidence(q,read){
 if(!validAnnualQuery(q)||typeof read!=='function')throw Error('annual query');
 const schools=[];
 for(const id of q.schoolIds){
  const history=await read(historyRequest(id));
  // Do not fetch a second payload if history is not bound to the requested school.
  if(history?.school_id!==id||history?.level!==1||history?.scope!=='history'||history?.historyStatus!=='OK'||Object.hasOwn(history,'error'))throw Error('history unavailable');
  const current=await read(schoolApiRequest({source:'schoolBasicStats',schoolId:id}));
  schools.push(projectAnnualEvidence(id,history,current));
 }
 return compareAnnualEvidence(schools);
}
