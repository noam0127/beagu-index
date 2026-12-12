// DEV-0713: deterministic natural-language lookup and comparison handoff, public metadata only.
import {exactDirectorySchools} from "./directory-search.mjs";
export function parseNatural(input){
 const q=String(input??"").normalize("NFKC").trim().replace(/\s+/g," ");
 if(!q||q.length>300)return null;
 const cmp=/^(?:(202[3-6])년?\s+)?((?:(?:서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주)\s+)?[가-힣A-Za-z0-9·]+?(?:초등학교|초))\s*(?:,|와|과|랑|및)\s*((?:(?:서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주)\s+)?[가-힣A-Za-z0-9·]+?(?:초등학교|초))\s*(?:(202[3-6])년?\s*)?비교(?:해\s*줘|해\s*주세요|하기|해)?[.!?]?$/u.exec(q);
 if(cmp){
   if(cmp[1]&&cmp[4]&&cmp[1]!==cmp[4])return null;
   return {kind:"compareSchools",names:[cmp[2],cmp[3]],year:cmp[1]||cmp[4]?Number(cmp[1]||cmp[4]):null};
 }
 const school=/^((?:(?:서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주)\s+)?[가-힣A-Za-z0-9·]+?(?:초등학교|초))(?:를|을)?(?:\s*(?:찾아\s*줘|찾아\s*주세요|검색(?:해\s*줘|해\s*주세요)?|보여\s*줘|보여\s*주세요))?[.!?]?$/u.exec(q);
 if(school)return {kind:"lookup",field:"school",query:school[1]};
 const region=/^(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주)(?:특별자치도|특별자치시|특별시|광역시|도)?(?:\s+([가-힣]{1,12}(?:시|군|구)?))?(?:에\s*있는|의|에서)?\s*(?:초등)?학교\s*(?:찾아\s*줘|찾아\s*주세요|검색(?:해\s*줘|해\s*주세요)?|보여\s*줘|보여\s*주세요)[.!?]?$/u.exec(q);
 if(region)return {kind:"lookup",field:"region",query:[region[1],region[2]].filter(Boolean).join(" ")};
 return null;
}

export function canonicalSchool(name){
 return String(name??"").normalize("NFKC").toLocaleLowerCase("ko-KR").replace(/\s+/g,"").replace(/(?:초등학교|초)$/u,"");
}

export function exactSchoolCandidates(rows,name){
 return exactDirectorySchools(rows,name).map(row=>({id:row.id,name:row.name,region:row.region,district:row.district}));
}

export function comparisonLink(ids,year){
 if(!Array.isArray(ids)||ids.length!==2||ids[0]===ids[1]||!ids.every(id=>typeof id==="string"&&/^[A-Z0-9]{7}$/.test(id))||![2023,2024,2025,2026].includes(year))throw new Error("비교 학교 또는 연도 오류");
 return "../../statistics.html?compare="+encodeURIComponent(ids.map(id=>id+":"+year).join(","));
}

export function sourceDate(iso){
 const d=new Date(iso);
 if(!Number.isFinite(d.getTime()))throw new Error("명부 기준일 오류");
 return new Intl.DateTimeFormat("ko-KR",{timeZone:"Asia/Seoul",year:"numeric",month:"long",day:"numeric"}).format(d);
}
