// Only server-held, separately reviewed comparisons for this exact approved score.
// Never use averages to infer a percentile or forward peer scores, counts or review evidence.
import {approved2026ReleaseIsOldEnough} from './release-policy.mjs';
const grades=['매우 낮음','낮음','중간','높음','매우 높음'];
const regions=new Set('서울 부산 대구 인천 광주 대전 울산 세종 경기 강원 충북 충남 전북 전남 경북 경남 제주'.split(' '));
const sizes=new Set(['60명 이하','61~299명','300~599명','600명 이상']);
function grade(x){
 if(!Number.isSafeInteger(x?.schools)||x.schools<5||!Number.isFinite(x.p)||x.p<0||x.p>100)return null;
 return grades[Math.min(4,Math.floor(x.p/20))];
}
export function reviewedComparison(c,year,school,label,value){
 if(![2025,2026].includes(year)||!Number.isFinite(value)||value<0||value>100)return null;
 const level=year===2025?1:2,edition=year===2025?'2025-CURATED':'2026-DOMAIN-Q50-BURDEN-R4';
 if(c?.schema!=='BURDEN-RANK-2'||c.status!=='APPROVED'||c.privacy_status!=='PASSED'||
    c.school!==school||c.year!==year||c.label!==label||c.value!==value||c.edition!==edition||c.level!==level||
    c.withdrawn!==false||c.active!==true||c.small_cell_reviewed!==true||c.differencing_reviewed!==true||
    c.identity_reviewed!==true||c.question_reviewed!==true||
    ![c.approval_evidence,c.approved_by,c.approved_at].every(v=>typeof v==='string'&&v.trim())||
    !(Date.parse(c.approved_at)<=Date.now())||
    (year===2026&&!approved2026ReleaseIsOldEnough(c.approved_at)))return null;
 const national=grade(c.national),regional=regions.has(c.region)?grade(c.regional):null;
 const sizeYear=year===2025?2024:2026;
 const similar=c.sizeYear===sizeYear&&sizes.has(c.size)?grade(c.similar):null;
 if(!national&&!regional&&!similar)return null;
 return {schema:'BURDEN-RANK-2',status:'APPROVED',year,edition,school,label,value,level,
  national:national?{p:c.national.p,label:national}:null,
  region:regional?c.region:null,regional,size:similar?c.size:null,sizeYear:similar?sizeYear:null,similar};
}
