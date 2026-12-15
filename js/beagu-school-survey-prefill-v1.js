/* Public school-only 2026 survey routing. No participant/referral identifiers. */
(function(root){
'use strict';
const idOK=id=>typeof id==='string'&&/^[A-Z0-9]{7}$/.test(id);
const end=Date.parse('2027-02-16T00:00:00+09:00');
const formPath='/forms/d/e/1FAIpQLSf3fY3b4amMyIpBLpU4tK69Bf3ZNVQ2r7eH2vBUUn0gxz7lYQ/viewform';
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o||{},k);
function resolve(id,directory,config,now=Date.now()){
 if(!idOK(id)||now>=end||!Array.isArray(directory?.rows))return null;
 const matches=directory.rows.filter(row=>Array.isArray(row)&&row[0]===id);
 if(matches.length!==1)return null;
 const [,name,region,office,establishment]=matches[0];
 if(typeof name!=='string'||!name.trim()||!own(config?.regions,region))return null;
 const branch=config.regions[region];
 if(!own(branch.offices,office))return null;
 const fields=[config.regionEntry,branch.entry,config.schoolEntry];
 if(fields.some(i=>typeof i!=='string'||!/^\d{1,12}$/.test(i))||new Set(fields).size!==3)return null;
 let url;try{url=new URL(config.formUrl);}catch(_){return null;}
 if(url.origin!=='https://docs.google.com'||url.pathname!==formPath||url.search||url.hash||url.username||url.password)return null;
 url.searchParams.set('usp','pp_url');
 url.searchParams.set('entry.'+fields[0],branch.label);
 url.searchParams.set('entry.'+fields[1],branch.offices[office]);
 url.searchParams.set('entry.'+fields[2],name);
 return Object.freeze({id,name,region,office,establishment,url:url.href});
}
let pending;
function load(){
 if(!pending)pending=Promise.all(['data/public-compare-school-directory-v1.json?v=20261122-directory1','data/school-survey-prefill-2026-v1.json'].map(async path=>{
  const response=await root.fetch(path,{cache:'default',credentials:'omit'});if(!response.ok)throw Error('SCHOOL_SURVEY_UNAVAILABLE');return response.json();
 })).catch(error=>{pending=null;throw error;});
 return pending;
}
async function get(id){const [directory,config]=await load();return resolve(id,directory,config);}
function landing(doc){
 const params=new URLSearchParams(root.location.search);if(!params.has('school')||params.has('ref'))return;
 const id=params.get('school'),button=doc.getElementById('surveyFormLink'),notice=doc.getElementById('schoolSurveyPrefillStatus');
 if(!button||!notice)return;
 notice.hidden=false;notice.textContent='학교별 조사 정보를 확인하고 있습니다.';
 button.removeAttribute('href');button.setAttribute('aria-disabled','true');
 const fail=()=>{button.href='/go/survey/';button.removeAttribute('aria-disabled');notice.textContent='학교별 미리 입력 정보를 확인하지 못했습니다. 일반 조사에서 직접 학교 정보를 입력해 주세요.';};
 if(!idOK(id)||params.getAll('school').length!==1){fail();return;}
 get(id).then(school=>{
  if(!school){fail();return;}
  button.href=school.url;button.removeAttribute('aria-disabled');
  notice.textContent=school.name+' · '+school.region+' · '+school.office+' — 학교 정보가 미리 입력됩니다. 실제 근무학교와 일치하는지 확인해 주세요.';
 }).catch(fail);
}
const api=Object.freeze({resolve,get,landing,idOK});
if(typeof module==='object'&&module.exports)module.exports=api;
else{root.BeaguSchoolSurveyPrefill=api;if(root.document.getElementById('schoolSurveyPrefillStatus'))landing(root.document);}
})(typeof window==='object'?window:null);
