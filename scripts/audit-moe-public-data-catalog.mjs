// Development-only local audit. Accept normalized official CSV rows as JSON; no network.
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
export function auditMoeMetadata(rows,scope){
 const hold=reason=>({status:"withheld",reason,directCount:null,expandedCount:null,coverage:null,entries:[]});
 const str=x=>typeof x==="string"&&x.trim().length>0;
 if(!scope||scope.officialSnapshotVerified!==true||scope.completeSnapshot!==true||scope.providerRosterVerified!==true||!str(scope.sourceUrl)||!str(scope.version)||!/^[a-f0-9]{64}$/i.test(scope.sha256??"")||!Number.isSafeInteger(scope.expectedRows)||scope.expectedRows<1||!Array.isArray(rows)||rows.length!==scope.expectedRows||!Array.isArray(scope.providers)||!scope.providers.length)return hold("incomplete-or-unverified-source");
 const providers=new Map();let direct=0;
 for(const p of scope.providers){
  if(!p||!str(p.code)||!str(p.name)||!["direct","expanded"].includes(p.scope)||providers.has(p.code))return hold("provider-roster-invalid");
  if(p.scope==="direct"){if(p.name!=="교육부")return hold("direct-provider-invalid");direct++;}
  providers.set(p.code,p);
 }
 if(direct!==1)return hold("direct-provider-ambiguous");
 const seen=new Set(),entries=[];
 for(const row of rows){
  if(!row||!str(row["목록키"])||!str(row["목록유형"])||!str(row["목록명"])||!str(row["제공기관코드"])||!str(row["제공기관"]))return hold("metadata-row-invalid");
  const key=JSON.stringify([row["목록키"],row["목록유형"]]);if(seen.has(key))return hold("duplicate-list-key");seen.add(key);
  const p=providers.get(row["제공기관코드"]);
  if(!p){if(row["제공기관"]==="교육부")return hold("unmapped-direct-provider");continue;}
  if(row["제공기관"]!==p.name)return hold("provider-name-code-conflict");
  entries.push({id:row["목록키"],type:row["목록유형"],title:row["목록명"],providerCode:p.code,provider:p.name,scope:p.scope,status:"discovered",originalsAcquired:false,reportEligible:false});
 }
 if(!entries.some(x=>x.scope==="direct"))return hold("no-direct-datasets");
 return {status:"snapshot-inventory-only",reason:null,directCount:entries.filter(x=>x.scope==="direct").length,expandedCount:entries.filter(x=>x.scope==="expanded").length,coverage:null,source:{url:scope.sourceUrl,version:scope.version,sha256:scope.sha256,rows:scope.expectedRows},entries};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){if(process.argv.length!==4)throw Error('usage: node scripts/audit-moe-public-data-catalog.mjs rows.json verified-scope.json');const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));const r=auditMoeMetadata(read(process.argv[2]),read(process.argv[3]));console.log(JSON.stringify(r,null,2));if(r.status==='withheld')process.exitCode=1;}
