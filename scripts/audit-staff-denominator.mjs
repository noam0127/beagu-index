import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
export function auditCertifiedStaffSnapshot(s){
 if(s?.source_year!==2026||s?.columns?.join(",")!=="school_id,student_count,certified_teacher_total,certified_male_count,second_grade_count"||!Array.isArray(s.rows))throw Error("schema");
 const seen=new Set();let valid=0;
 for(const r of s.rows){
  if(!Array.isArray(r)||r.length!==5||typeof r[0]!=="string"||!/^[A-Z0-9]{7}$/.test(r[0])||seen.has(r[0])||!r.slice(1).every(v=>Number.isSafeInteger(v)&&v>=0)||r[2]===0||r[3]>r[2]||r[4]>r[2])throw Error("invalid row");
  seen.add(r[0]);valid++;
 }
 return {rows:valid,uniqueSchoolCodes:seen.size,allPositionTeacherCountsVerified:0,activeStaffCountsVerified:0,fteVerified:0,officialStudentTeacherRatioVerified:0};
}
export function staffMetricEligibility(kind, evidence){
 const hold=reason=>({status:"withheld",value:null,reason});
 if(!["all-position-headcount","active-available-headcount","fte","official-student-teacher-ratio"].includes(kind))return hold("unknown metric");
 if(!evidence||evidence.scope!=="domestic-elementary"||evidence.publicApproved!==true||evidence.withdrawn!==false||evidence.independentReview!==true||evidence.definitionVerified!==true||evidence.schoolIdentityVerified!==true||evidence.latestEditionVerified!==true||evidence.metric!==kind||typeof evidence.sourceVersion!=="string"||!evidence.sourceVersion.trim()||typeof evidence.referenceDate!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(evidence.referenceDate)||!Number.isFinite(Date.parse(evidence.referenceDate))||new Date(evidence.referenceDate).toISOString().slice(0,10)!==evidence.referenceDate||!Number.isFinite(evidence.value)||evidence.value<0)return hold("missing distinct approved evidence");
 const allowed={"all-position-headcount":"6-가","active-available-headcount":"verified-availability-aggregate","fte":"verified-hours-aggregate","official-student-teacher-ratio":"official-ratio-publication"};
 if(evidence.indicator!==allowed[kind])return hold("denominator or definition mismatch");
 if(kind.endsWith("headcount")&&!Number.isSafeInteger(evidence.value))return hold("noninteger headcount");
 return {status:"descriptive-only",value:evidence.value,reason:null};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)console.log(JSON.stringify(auditCertifiedStaffSnapshot(JSON.parse(fs.readFileSync('data/public-school-basics-2026-v1.json','utf8'))),null,2));
