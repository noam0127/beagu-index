/* Public school-only 2026 survey routing. No participant/referral identifiers. */
(function(root){
'use strict';
const idOK=id=>typeof id==='string'&&/^[A-Z0-9]{7}$/.test(id);
const end=Date.parse('2027-02-16T00:00:00+09:00');
const formPath='/forms/d/e/1FAIpQLSf3fY3b4amMyIpBLpU4tK69Bf3ZNVQ2r7eH2vBUUn0gxz7lYQ/viewform';
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o||{},k);
const isOpen=()=>Date.now()<end;
function identify(id,directory){
 if(!idOK(id)||!Array.isArray(directory?.rows))return null;
 const matches=directory.rows.filter(row=>Array.isArray(row)&&row[0]===id);
 if(matches.length!==1)return null;
 const [,name,region,office,establishment]=matches[0];
 if([name,region,office].some(v=>typeof v!=='string'||!v.trim()))return null;
 return Object.freeze({id,name,region,office,establishment});
}
function resolve(id,directory,config,now=Date.now()){
 const school=identify(id,directory);
 if(!school||now>=end||!own(config?.regions,school.region))return null;
 const {name,region,office}=school;
 const branch=config.regions[region];
 if(!own(branch?.offices,office)||![branch.label,branch.offices[office]].every(x=>typeof x==='string'&&x.trim()))return null;
 const fields=[config.regionEntry,branch.entry,config.schoolEntry];
 if(fields.some(i=>typeof i!=='string'||!/^\d{1,12}$/.test(i))||new Set(fields).size!==3)return null;
 let url;try{url=new URL(config.formUrl);}catch(_){return null;}
 if(url.origin!=='https://docs.google.com'||url.pathname!==formPath||url.search||url.hash||url.username||url.password)return null;
 url.searchParams.set('usp','pp_url');
 url.searchParams.set('entry.'+fields[0],branch.label);
 url.searchParams.set('entry.'+fields[1],branch.offices[office]);
 url.searchParams.set('entry.'+fields[2],name);
 return Object.freeze({...school,url:url.href});
}
function cachedJson(path){
 let pending;
 return ()=>pending??=(async()=>{
  const response=await root.fetch(path,{cache:'default',credentials:'omit'});
  if(!response.ok)throw Error('SCHOOL_SURVEY_UNAVAILABLE');
  return response.json();
 })().catch(error=>{pending=null;throw error;});
}
const directory=cachedJson('data/public-compare-school-directory-v1.json?v=20261122-directory1');
const config=cachedJson('assets/school-survey-prefill-2026-v1.json?v=20261216-together-r1');
async function publicSchool(id){return identify(id,await directory());}
async function get(id){
 if(!idOK(id)||!isOpen())return null;
 const [rows,mapping]=await Promise.all([directory(),config()]);
 return resolve(id,rows,mapping);
}
let landingPromise=null;
function landing(doc){
 const params=new URLSearchParams(root.location.search);if(!params.has('school')||params.has('ref'))return;
 const id=params.get('school'),button=doc.getElementById('surveyFormLink'),notice=doc.getElementById('schoolSurveyPrefillStatus');
 if(!button||!notice)return;
 notice.hidden=false;notice.textContent='학교별 조사 정보를 확인하고 있습니다.';
 const qr=params.has('qr');
 function disable(message){
  button.removeAttribute('href');button.setAttribute('aria-disabled','true');
  notice.textContent=message;
 }
 const closed='2026년 교직문화 조사가 종료되었습니다.';
 const fail=()=>{disable(isOpen()?'학교 정보를 확인하지 못했습니다. 학교 검색에서 학교를 다시 선택해 주세요.':closed);return null;};
 disable(notice.textContent);
 button.addEventListener('click',event=>{
  if(!isOpen()){event.preventDefault();disable(closed);}
 });
 if(!idOK(id)||params.getAll('school').length!==1||!isOpen()){landingPromise=Promise.resolve(fail());return landingPromise;}
 // v2.02.26 — v2.02.26부터는 외부 구글 폼이 아니라 배구지수 자체설문(survey.html)에 그 학교를 미리 채운다.
 // QR(&qr)도 구글 폼으로 이동하지 않고, 자체설문 JS가 이 결과를 받아 학교를 채운 뒤 설문 화면을 연다.
 landingPromise=get(id).then(school=>{
  if(!school||!isOpen())return fail();
  button.href=school.url;button.removeAttribute('aria-disabled');
  notice.textContent=school.name+' · '+school.region+' · '+school.office+' — 학교 정보가 미리 입력됩니다. 실제 근무학교와 일치하는지 확인해 주세요.';
  const detail={school:{id:school.id,name:school.name,region:school.region,office:school.office,establishment:school.establishment},qr};
  try{root.dispatchEvent(new CustomEvent('beagu:school-survey-prefill',{detail}));}catch(_){/* ignore */}
  return detail;
 }).catch(()=>fail());
 return landingPromise;
}
const api=Object.freeze({resolve,get,publicSchool,landing,idOK,isOpen,landingInfo:()=>landingPromise||Promise.resolve(null)});
if(typeof module==='object'&&module.exports)module.exports=api;
else{root.BeaguSchoolSurveyPrefill=api;if(root.document.getElementById('schoolSurveyPrefillStatus'))landing(root.document);}
})(typeof window==='object'?window:null);
