/* Public 2027 improvement-report links. No auth, school data or per-school network calls. */
(() => {
 'use strict';
 const base='/agents/institution-reports/';
 const schoolId=/^[A-Z0-9]{7}$/;
 const slug=x=>Array.from(x,c=>c.codePointAt(0).toString(16)).join('-');
 const officeName=x=>String(x||'').replace(/\((?:마산센터|진해센터)\)$/,'');
 let registry, pending, failedUntil=0;
 const sequences=new WeakMap();
 async function read(){
  if(registry)return registry;
  if(Date.now()<failedUntil)return null;
  if(!pending)pending=fetch(base+'links.json',{credentials:'omit',cache:'default'}).then(r=>{
   if(!r.ok)throw Error('REPORTS_NOT_PUBLISHED');return r.json();
  }).then(d=>{
   if(d?.schema!=='beagu.institution-report-links.v1'||d.targetYear!==2027||!Array.isArray(d.schools)||!Array.isArray(d.offices)||!Array.isArray(d.regions)||d.schools.length>10000||d.offices.length>300||d.regions.length!==17||!d.schools.every(id=>typeof id==='string'&&schoolId.test(id)))throw Error('REPORT_LINK_INDEX_INVALID');
   const schools=new Set(d.schools),offices=new Map(),regions=new Map();
   for(const row of d.offices){
    if(!Array.isArray(row)||row.length!==3||!row.every(v=>typeof v==='string')||row[2]!=='office/'+slug(row[0])+'-'+slug(row[1]))throw Error('REPORT_LINK_INDEX_INVALID');
    offices.set(row[0]+'|'+row[1],{name:row[1],key:row[2]});
   }
   for(const row of d.regions){
    if(!Array.isArray(row)||row.length!==3||!row.every(v=>typeof v==='string')||row[2]!=='region/'+slug(row[0]))throw Error('REPORT_LINK_INDEX_INVALID');
    regions.set(row[0],{name:row[1],key:row[2]});
   }
   return registry={schools,offices,regions};
  }).catch(()=>{failedUntil=Date.now()+60000;return null}).finally(()=>{pending=null});
  return pending;
 }
 async function paint(host,selector){
  if(!host)return;
  const seq=(sequences.get(host)||0)+1;sequences.set(host,seq);
  host.hidden=true;host.removeAttribute('href');host.textContent='';
  if(!selector)return;
  const d=await read();
  if(!d||sequences.get(host)!==seq||!host.isConnected)return;
  const report=selector(d);if(!report)return;
  host.href=base+report.key+'.html';host.textContent=report.name+' · 2027 교직문화 개선 보고서 →';host.hidden=false;
 }
 function school(host,id,name){return paint(host,schoolId.test(String(id||''))?d=>d.schools.has(String(id))?{key:'school/'+id,name:String(name||'우리 학교')}:null:null)}
 function region(host,region,office){
  region=String(region||'');office=officeName(office);
  if(!region||region==='재외한국학교')return paint(host,null);
  return paint(host,d=>{
   if(!office)return d.regions.get(region);
   // Directly administered region (e.g. Sejong) uses the province report.
   if(d.regions.get(region)?.name===office)return d.regions.get(region);
   return d.offices.get(region+'|'+office);
  });
 }
 window.BeaguInstitutionReports=Object.freeze({school,region});
})();
