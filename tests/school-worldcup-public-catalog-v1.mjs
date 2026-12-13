import {readFileSync} from "node:fs";
import {parseCsv,inspectCatalog,validateSeed} from "../lib/school-worldcup-public-catalog-v1.mjs";
function runChecks(){
 let checks=0;const assert=(v,msg)=>{if(!v)throw Error(msg);checks++};const throws=(fn,msg)=>{let ok=false;try{fn()}catch{ok=true}assert(ok,msg)};
 const g=[{id:"moe",names:["교육부"]},{id:"gangwon",names:["강원도교육청","강원특별자치도교육청"]}];
 const h="목록키,목록명,제공기관,제공기관코드,목록유형";
 const fixture="\uFEFF"+h+"\r\n001,\"제목,가\",교육부,01,FILE\r\n002,\"두 줄\r\n\"\"인용\"\"\",강원특별자치도교육청,02,API\r\n003,기타,교육부서,03,FILE\r\n";
 const opts={sourceId:"15062804",expectedRows:3,groups:g};
 const a=inspectCatalog(fixture,opts);
 assert(a.observedRows===3,"row count");assert(a.selectedCount===2,"exact provider");assert(a.counts.moe===1,"MOE");assert(a.counts.gangwon===1,"alias");assert(a.selected[0].id==="001","leading zeros");assert(a.selected[0].title==="제목,가","quoted comma");assert(a.selected[1].title.includes('"인용"'),"escaped quote");assert(a.unmappedProviders[0].provider==="교육부서","no substring match");assert(a.snapshotRowAuditPassed,"snapshot count");assert(a.scopeComplete===false,"no global completeness");assert(a.selected.every(x=>x.stage==="metadata_only"),"metadata only");
 assert(!inspectCatalog(fixture,{...opts,expectedRows:4}).snapshotRowAuditPassed,"missing rows");assert(!inspectCatalog(fixture,{...opts,expectedRows:null}).snapshotRowAuditPassed,"unknown denominator");assert(inspectCatalog(fixture+"001,duplicate,교육부,01,FILE", {...opts,expectedRows:4}).duplicateKeys.length===1,"duplicate");assert(!inspectCatalog(fixture+"004,missing,,01,FILE", {...opts,expectedRows:4}).snapshotRowAuditPassed,"missing provider");assert(inspectCatalog(fixture.replace("제공기관,","제공기관명,"),{...opts,sourceId:"15121937"}).selectedCount===2,"annual schema");
 throws(()=>inspectCatalog("a,b\n1,2",opts),"schema rejection");throws(()=>parseCsv('a,b\n"bad,2'),"unfinished quote");throws(()=>parseCsv("a,b\n1,2,3"),"width");throws(()=>parseCsv("a,a\n1,2"),"duplicate header");throws(()=>parseCsv('a,b\n"ok"x,2'),"junk after quote");throws(()=>inspectCatalog(fixture,{...opts,groups:[...g,{id:"other",names:["교육부"]}]}),"duplicate alias");
 return checks;
}
const n=runChecks();
const seed=JSON.parse(readFileSync(new URL("../docs/school-worldcup-public-catalog-seed-v1.json",import.meta.url),"utf8"));
console.log("PASS",n,validateSeed(seed));
