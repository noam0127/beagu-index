import {createCatalogRefresh,projectSchoolInfoCatalog,SCHOOLINFO_CATALOG} from '../preview/beagu-v3/education-catalog-refresh.mjs';
import {createReferenceIndex} from '../preview/beagu-v3/education-reference-ledger.mjs';
import {VERIFIED_LINKS} from '../preview/beagu-v3/education-reference-seed.mjs';
import {createIntelligenceReader} from '../preview/beagu-v3/intelligence-reader.mjs';
// Minimal factual projection of the public catalogue observed 2026-12-12, not full CSV.
const fixture={'@context':'https://schema.org','@type':'Dataset',name:'한국교육학술정보원_학교알리미_학교정보',url:'https://www.data.go.kr/data/15134838/fileData.do',identifier:'15134838',inLanguage:'ko',license:{name:'이용허락범위 제한 없음',url:'https://www.data.go.kr/ugs/selectPortalPolicyView.do'},isAccessibleForFree:true,datePublished:'2024-09-03',dateModified:'2025-11-11',creator:{name:'한국교육학술정보원'},encodingFormat:'CSV',includedInDataCatalog:{url:'https://www.data.go.kr'}};
async function runChecks(){
 let n=0;const check=(ok,label)=>{if(!ok)throw Error(label);n++};const rejects=(f,label)=>{let yes=false;try{f()}catch{yes=true}check(yes,label)};
 const last=VERIFIED_LINKS.at(-1),day='2026-12-12',projected=projectSchoolInfoCatalog(fixture,day);
 check(JSON.stringify(projected)===JSON.stringify(last),'actual metadata seed matches');
 check(createReferenceIndex(VERIFIED_LINKS).coverage().tracked===5,'five links');
 check(projectSchoolInfoCatalog({...fixture,description:'untrusted body',creator:{name:fixture.creator.name,contactPoint:{telephone:'private'}}},day).review===null,'discard body/contact');
 check(!JSON.stringify(projectSchoolInfoCatalog({...fixture,description:'untrusted body'},day)).includes('untrusted'),'body not retained');
 rejects(()=>projectSchoolInfoCatalog({...fixture,url:'https://evil.test'},day),'link mismatch');
 rejects(()=>projectSchoolInfoCatalog({...fixture,identifier:'999'},day),'id mismatch');
 rejects(()=>projectSchoolInfoCatalog({...fixture,license:{name:'restricted'}},day),'rights');
 rejects(()=>projectSchoolInfoCatalog({...fixture,dateModified:'2027-01-01'},day),'future date');
 rejects(()=>projectSchoolInfoCatalog({...fixture,datePublished:'2025-02-30'},day),'bad day');
 rejects(()=>projectSchoolInfoCatalog({...fixture,creator:{name:'other'}},day),'wrong provider');
 rejects(()=>createReferenceIndex([{...last,publisher:'한국교육시설안전원'}]),'publisher scope');
 rejects(()=>createReferenceIndex([{...VERIFIED_LINKS[0],licenseNotice:last.licenseNotice}]),'notice scope');
 let raw=fixture,opts={},calls=[],decoderText='',now=Date.parse('2026-12-12T03:00:00+09:00'),hold=null,cancelled=0;
 // Simulated transport with byte stream, not a live request. Real decoder exercised under Node.
 const fetcher=async(url,options)=>{
  calls.push({url,options});decoderText=JSON.stringify(raw);const bytes=new Uint8Array([123,125]);let first=true;
  return {ok:true,redirected:false,url,headers:{get:k=>k==='content-type'?'text/html;charset=UTF-8':null},body:{cancel:async()=>{cancelled++},getReader:()=>({read:async()=>{if(hold)return new Promise(r=>{hold.release=r});if(first){first=false;return {done:false,value:bytes}}return {done:true}},cancel:async()=>{cancelled++},releaseLock(){}})},...opts};
 };
 const refresh=createCatalogRefresh({fetcher,decode:()=>decoderText,clock:()=>now,deadlineMs:30});
 let r=await refresh(VERIFIED_LINKS);check(r.status==='unchanged'&&r.observedOn===day,'unchanged no duplicate');
 check(calls[0].url===SCHOOLINFO_CATALOG.url&&calls[0].options.credentials==='omit'&&calls[0].options.redirect==='error'&&!Object.hasOwn(calls[0].options.headers,'Authorization'),'fixed keyless request');
 check((await refresh(VERIFIED_LINKS.slice(0,-1))).status==='candidate','new source candidate');
 now+=86400000;raw={...fixture,dateModified:'2026-12-12'};r=await refresh(VERIFIED_LINKS);
 check(r.status==='candidate'&&r.row.sourceUpdatedOn==='2026-12-12'&&r.previousObservedOn===day,'changed metadata');
 check(createReferenceIndex([...VERIFIED_LINKS,r.row]).coverage().tracked===5,'candidate valid but not written');
 now-=86400000;check((await refresh(VERIFIED_LINKS)).status==='review_required','same-day change');now+=86400000;
 raw={...fixture,dateModified:'2024-10-01'};check((await refresh(VERIFIED_LINKS)).status==='review_required','date rollback');
 raw={...fixture,license:{name:'restricted'}};check((await refresh(VERIFIED_LINKS)).status==='review_required','rights change');
 raw=fixture;const count=calls.length;
 check((await refresh([...VERIFIED_LINKS,{...last,observedOn:'2026-12-13',status:'withdrawn'}])).status==='withdrawn'&&calls.length===count,'no resurrect');
 check((await refresh([last,last])).status==='invalid_history','invalid history');
 opts={redirected:true};check((await refresh(VERIFIED_LINKS)).status==='unavailable','redirect rejected');opts={url:'https://evil.test'};check((await refresh(VERIFIED_LINKS)).status==='unavailable','response url rejected');
 opts={headers:{get:k=>k==='content-length'?'999999': 'application/json'}};check((await refresh(VERIFIED_LINKS)).status==='unavailable','oversize header');
 opts={body:{getReader:()=>({read:async()=>({done:false,value:new Uint8Array(65537)}),cancel:async()=>{cancelled++},releaseLock(){}})}};check((await refresh(VERIFIED_LINKS)).status==='unavailable','stream cap');
 opts={};hold={};const p=refresh(VERIFIED_LINKS);for(let i=0;i<30&&!hold.release;i++)await new Promise(r=>setTimeout(r,0));check(typeof hold.release==='function','held transport');
 check((await refresh(VERIFIED_LINKS)).status==='busy','single flight');check((await p).status==='timeout','bounded timeout');
 check((await refresh(VERIFIED_LINKS)).status==='busy','late reader retains slot');hold.release({done:true});hold=null;await new Promise(r=>setTimeout(r,0));check((await refresh(VERIFIED_LINKS)).status==='unchanged','next run recovers');
 const a=new AbortController();a.abort();check((await refresh(VERIFIED_LINKS,a.signal)).status==='cancelled','cancel');
 const service=createIntelligenceReader({authorize:async()=>({subject:'anonymous_public',level:0,revision:0,expiresAt:9000}),clock:()=>1000,reserveQuota:async()=>true,readPublic:async()=>{throw Error('no live fetch')},referenceHistory:VERIFIED_LINKS.slice(0,-1)});
 r=await service({mode:0,queries:[{source:'educationReferences',topic:'all'}]},{});check(r.ok&&r.results[0].total===4,'trusted explicit history integration');
 return n;
}
console.log('PASS '+await runChecks()+' catalogue refresh checks');
