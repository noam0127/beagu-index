// Reviewed five-band domain comparison contract (BURDEN-RANK-2).
// Percentiles are computed only from server-held, already approved school values.
// Never infer a percentile from averages, and never forward peer scores or counts.
export const DOMAIN_RANK_GRADES=['매우 낮음','낮음','중간','높음','매우 높음'];
export const DOMAIN_RANK_REGIONS=new Set('서울 부산 대구 인천 광주 대전 울산 세종 경기 강원 충북 충남 전북 전남 경북 경남 제주'.split(' '));
export const DOMAIN_RANK_SIZES=new Set(['60명 이하','61~299명','300~599명','600명 이상']);
export function domainRankGrade(p){
 return typeof p==='number'&&Number.isFinite(p)&&p>=0&&p<=100?DOMAIN_RANK_GRADES[Math.min(4,Math.floor(p/20))]:null;
}
function rankPoint(x){
 if(!x||typeof x!=='object')return null;
 const p=x.p;
 if(typeof p!=='number'||!Number.isFinite(p)||p<0||p>100)return null;
 if(!Number.isSafeInteger(x.schools)||x.schools<5)return null;
 const label=domainRankGrade(p);
 return label?{p,label}:null;
}
// `rank` is {value, region, size, national:{p,schools}, regional:{...}, similar:{...}}
// read from the server-held rank table for exactly this approved score.
export function buildDomainComparison({year,edition,school,label,value,level,sizeYear,rank}){
 if(![2025,2026].includes(year)||typeof school!=='string'||!/^[A-Z0-9]{7}$/.test(school))return null;
 if(typeof label!=='string'||!label||typeof value!=='number'||!Number.isFinite(value)||value<0||value>100)return null;
 if(!rank||typeof rank!=='object')return null;
 const rv=Number(rank.value);
 if(!Number.isFinite(rv)||Math.abs(rv-value)>0.000001)return null;
 const national=rankPoint(rank.national),regional=rankPoint(rank.regional),similar=rankPoint(rank.similar);
 if(!national&&!regional&&!similar)return null;
 const region=regional&&DOMAIN_RANK_REGIONS.has(rank.region)?rank.region:null;
 const size=similar&&DOMAIN_RANK_SIZES.has(rank.size)?rank.size:null;
 return {schema:'BURDEN-RANK-2',status:'APPROVED',year,edition,school,label,value,level,
  national,region,regional:region?regional.label:null,size,sizeYear:size?sizeYear:null,similar:similar?similar.label:null};
}
