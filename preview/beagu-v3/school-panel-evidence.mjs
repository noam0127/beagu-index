// DEV-0713 client projection guard. Never accept raw school data or arbitrary response fields.
import {compareAnnualEvidence,validAnnualQuery} from './school-annual-evidence.mjs';
import {validSchoolEvidenceQuery} from './school-evidence.mjs';
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const basic='beagu-level-api:percentiles:official-school-profile-2026',extended='beagu-level-api:percentiles:approved-september-participation',history='beagu-level-api:history:approved-official-facts';
const sample='학교 공식 공시 집계이며 교원 설문 표본이 아님',oldSample='공식 학교정보 집계이며 교원 설문 표본이 아님',septSample='공식 승인 자료의 분모·응답수는 기존 API에서 제공하지 않음. 추정 금지.';
const specs={students:['학생 수','명',100000,true],teachers:['교원 수','명',10000,true],classes:['학급 수','개',10000,true],students_per_class:['학급당 학생 수','명',1000,false],male_teacher_ratio:['남교사 비율','%',100,false],second_grade_teacher_ratio:['2급 정교사 비율','%',100,false],september_participation_rate:['2023년 9·4 참여율','%',100,false]};
const errors=['unauthorized','authorization_changed','level_locked','source_locked','source_unavailable','source_stale','reference_changed','cancelled','timeout','busy','rate_limited','unavailable','unsupported'];
const fail=code=>({ok:false,code});
const bounded=(n,s)=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=s[2]&&(!s[3]||Number.isSafeInteger(n));
const schoolId=id=>typeof id==='string'&&/^[A-Z0-9]{7}$/.test(id);
const basicKeys=['students','teachers','male_teacher_ratio','second_grade_teacher_ratio'];
const historicalKeys=['students','teachers','classes','students_per_class'];
const basicScope='학교알리미 기반 승인 학교정보. 조사 응답수·학교 순위·교직문화 점수 아님.';
const extScope='Lv2 기존 승인 항목만. 공시가격은 출처 연도 확인 전 미연동. 학교 순위·근무 적합성 추론 금지.';
function validMetric(m,key,year,sampleText){
 const s=specs[key];return exact(m,['key','label','value','unit','year','sample','status'])&&m.key===key&&m.label===s[0]&&m.unit===s[1]&&m.year===year&&m.sample===sampleText&&(m.value===null?m.status==='not_available':m.status==='verified_projection'&&bounded(m.value,s));
}
function validFact(f,year){
 if(!exact(f,['key','label','value','unit','referenceYear','provenance','sample'])||!historicalKeys.includes(f.key))return false;
 const s=specs[f.key];if(f.label!==s[0]||f.unit!==s[1]||!bounded(f.value,s))return false;
 if(year===2026)return ['students','teachers'].includes(f.key)&&f.referenceYear===2026&&f.provenance===basic&&f.sample===sample;
 return [2024,2025].includes(year)&&f.value>0&&Number.isInteger(f.referenceYear)&&f.referenceYear>=2023&&f.referenceYear<=year&&f.provenance===history&&f.sample===oldSample;
}
function validSchool(s,id){
 return exact(s,['schoolId','years'])&&s.schoolId===id&&Array.isArray(s.years)&&s.years.length===4&&s.years.every((y,i)=>exact(y,['year','participation','surveySample','surveyStatus','officialFacts'])&&y.year===2023+i&&(y.participation==='not_verified'||y.year===2025&&y.participation==='confirmed')&&y.surveySample===null&&y.surveyStatus==='sample_not_released'&&Array.isArray(y.officialFacts)&&y.officialFacts.length<=4&&y.officialFacts.every(f=>validFact(f,y.year))&&new Set(y.officialFacts.map(f=>f.key)).size===y.officialFacts.length);
}
// Key order is not semantically meaningful. Reject extra fields at every depth.
function equal(a,b){
 if(a===b)return true;
 if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
 return Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&equal(a[k],b[k]));
}
export function schoolCommand(mode,kind,ids){
 if(![1,2].includes(mode)||!Array.isArray(ids)||ids.length<1||ids.length>2||!ids.every(schoolId)||new Set(ids).size!==ids.length)return null;
 if(kind==='annual')return {mode,queries:[{source:'schoolAnnual',schoolIds:[...ids]}]};
 if(ids.length!==1)return null;
 if(kind==='basic'||kind==='extended'&&mode===2)return {mode,queries:[{source:kind==='basic'?'schoolBasicStats':'schoolExtended',schoolId:ids[0]}]};
 return null;
}
export function validateSchoolReply(req,reply){
 if(!exact(req,['mode','queries'])||![1,2].includes(req.mode)||!Array.isArray(req.queries)||req.queries.length!==1)return fail('unavailable');
 const q=req.queries[0],annual=validAnnualQuery(q),metric=validSchoolEvidenceQuery(q);
 if(!annual&&!metric||q.source==='schoolExtended'&&req.mode!==2)return fail('unavailable');
 if(exact(reply,['ok','code'])&&reply.ok===false&&errors.includes(reply.code))return fail(reply.code);
 if(!exact(reply,['ok','mode','depth','results'])||reply.ok!==true||reply.mode!==req.mode||reply.depth!==['guide','explore','research'][req.mode]||!Array.isArray(reply.results)||reply.results.length!==1)return fail('unavailable');
 const r=reply.results[0];
 if(annual){
  if(!exact(r,['source','schools','comparable','scope'])||r.source!==q.source||!Array.isArray(r.schools)||r.schools.length!==q.schoolIds.length||!r.schools.every((s,i)=>validSchool(s,q.schoolIds[i]))||!Array.isArray(r.comparable)||r.comparable.length>16)return fail('unavailable');
  const expected=compareAnnualEvidence(r.schools);
  if(!equal(r,expected))return fail('unavailable');
  return {ok:true,evidence:JSON.parse(JSON.stringify(expected))};
 }
 const ext=q.source==='schoolExtended',keys=ext?['september_participation_rate']:basicKeys;
 if(!exact(r,['source','schoolId','provenance','metrics','scope'])||r.source!==q.source||r.schoolId!==q.schoolId||r.provenance!==(ext?extended:basic)||r.scope!==(ext?extScope:basicScope)||!Array.isArray(r.metrics)||r.metrics.length!==keys.length||!r.metrics.every((m,i)=>validMetric(m,keys[i],ext?2023:2026,ext?septSample:sample)))return fail('unavailable');
 return {ok:true,evidence:JSON.parse(JSON.stringify(r))};
}
