// DEV-0713: only verified public 2.0 routes; no automatic redirect or credential transfer.
import {splitSchoolScope,exactDirectorySchools,directoryMatches} from "./directory-search.mjs";
export class DirectoryFreshnessError extends Error {
 constructor(code,generatedAt=null){super('공개 명부 갱신 필요');this.name='DirectoryFreshnessError';this.code=code;this.generatedAt=generatedAt;}
}
export function assertDirectoryFreshness(generatedAt,now=Date.now()){
 const date=typeof generatedAt==='string'?Date.parse(generatedAt):NaN;
 if(!Number.isFinite(date)||!Number.isFinite(now)||date>now+300000)throw new DirectoryFreshnessError('invalid_date');
 if(now-date>7*86400000)throw new DirectoryFreshnessError('stale',new Date(date).toISOString());
 return date;
}
export function lookupHandoff(intent,snapshot){
 if(intent?.kind==='compareSchools')return {href:'../../statistics.html',label:'기존 학교 비교 열기',note:'기존 비교 화면에서 학교와 연도를 직접 선택하세요.'};
 if(intent?.kind==='lookup'&&intent.field==='region')return {href:'../../search.html',label:'기존 지역검색 열기',note:'지역검색 창에서 지역명을 직접 입력하세요.'};
 // A URL may contain only a uniquely matched, fresh PUBLIC directory name.
 // Never forward the user's original question, an unknown name or a stale result.
 const q=intent?.kind==='lookup'&&intent.field==='school'&&typeof intent.query==='string'?intent.query.normalize('NFKC').trim().replace(/\s+/g,' '):'';
 let name='';
 if(q.length<=80&&/^[가-힣A-Za-z0-9· ]+(?:초등학교|초)$/u.test(q)&&!splitSchoolScope(q).region&&Array.isArray(snapshot?.rows)){
  try{
   assertDirectoryFreshness(snapshot.generatedAt);
   const matches=exactDirectorySchools(snapshot.rows,q);
   if(matches.length===1){
    const candidate=matches[0].name;
    if(typeof candidate==='string'&&candidate.length<=80&&/^[가-힣A-Za-z0-9· ]+(?:초등학교|초)$/u.test(candidate)&&/[가-힣]/u.test(candidate))name=candidate;
   }
  }catch{/* Unavailable or stale directory: manual search only. */}
 }
 return {href:'../../index.html'+(name?'?q='+encodeURIComponent(name):''),label:'기존 학교검색 열기',note:name?'확인된 공개 학교명이 기존 검색창에 입력됩니다.':'기존 검색창에서 학교명을 직접 입력하세요.'};
}

 // The live v2.00.16 participation page accepts only a province selection.
 // An office search may link to its province story, never pretend it is office-level evidence.
 const storyRegions=new Set('서울 부산 대구 인천 광주 대전 울산 세종 경기 강원 충북 충남 전북 전남 경북 경남 제주'.split(' '));
 export function regionStoryHandoff(intent,snapshot){
  if(intent?.kind!=='lookup'||intent.field!=='region'||typeof intent.query!=='string'||intent.query.length>80||!Array.isArray(snapshot?.rows))return null;
  try{
   assertDirectoryFreshness(snapshot.generatedAt);
   const matches=directoryMatches(snapshot.rows,intent.query,'region');
   const regions=new Set(matches.map(row=>row.region));
   if(regions.size!==1)return null;
   const [region]=regions;
   if(!storyRegions.has(region))return null;
   return {href:'../../survey.html?region='+encodeURIComponent(region)+'#tc-region-stories',label:region+' 교직문화 이야기 열기',note:'시·도 단위 공개 조사 이야기입니다. 교육지원청이나 개별 학교의 조사 결과를 뜻하지 않아요.'};
  }catch{return null}
 }
