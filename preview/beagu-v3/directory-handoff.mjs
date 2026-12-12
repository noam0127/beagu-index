// DEV-0713: only verified public 2.0 routes; no automatic redirect or credential transfer.
import {splitSchoolScope} from "./directory-search.mjs";
export class DirectoryFreshnessError extends Error {
 constructor(code,generatedAt=null){super('공개 명부 갱신 필요');this.name='DirectoryFreshnessError';this.code=code;this.generatedAt=generatedAt;}
}
export function assertDirectoryFreshness(generatedAt,now=Date.now()){
 const date=typeof generatedAt==='string'?Date.parse(generatedAt):NaN;
 if(!Number.isFinite(date)||!Number.isFinite(now)||date>now+300000)throw new DirectoryFreshnessError('invalid_date');
 if(now-date>7*86400000)throw new DirectoryFreshnessError('stale',new Date(date).toISOString());
 return date;
}
export function lookupHandoff(intent){
 if(intent?.kind==='compareSchools')return {href:'../../statistics.html',label:'기존 학교 비교 열기',note:'기존 비교 화면에서 학교와 연도를 직접 선택하세요.'};
 if(intent?.kind==='lookup'&&intent.field==='region')return {href:'../../search.html',label:'기존 지역검색 열기',note:'지역검색 창에서 지역명을 직접 입력하세요.'};
 // Only a school-name-shaped term is prefilled; never copy a raw question or session.
 const q=intent?.kind==='lookup'&&intent.field==='school'&&typeof intent.query==='string'?intent.query.normalize('NFKC').trim().replace(/\s+/g,' '):'';
 const safe=!splitSchoolScope(q).region&&q.length<=80&&/^[가-힣A-Za-z0-9· ]+(?:초등학교|초)$/u.test(q)&&/[가-힣]/u.test(q);
 return {href:'../../index.html'+(safe?'?q='+encodeURIComponent(q):''),label:'기존 학교검색 열기',note:safe?'선택하면 학교명이 기존 검색창에 입력됩니다.':'기존 검색창에서 학교명을 직접 입력하세요.'};
}
