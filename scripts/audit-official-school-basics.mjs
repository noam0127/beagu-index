// Development-only, no network or private data.
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
export function auditOfficialSchoolBasics(directory,basics){
 const require=(v,m)=>{if(!v)throw Error(m)};
 const columns=["school_id","student_count","certified_teacher_total","certified_male_count","second_grade_count"];
 const code=x=>typeof x==="string"&&/^[A-Z0-9]{7}$/.test(x);
 require(Array.isArray(directory?.rows)&&directory.count===directory.rows.length,"INVALID_DIRECTORY");
 require(basics?.source_year===2026&&JSON.stringify(basics.columns)===JSON.stringify(columns)&&Array.isArray(basics.rows),"INVALID_BASICS_SCHEMA");
 const ds=new Map(),bs=new Map();
 for(const row of directory.rows){require(Array.isArray(row)&&row.length===5&&code(row[0])&&typeof row[2]==="string"&&row[2]&&!ds.has(row[0]),"INVALID_OR_DUPLICATE_DIRECTORY");ds.set(row[0],row);}
 for(const row of basics.rows){
  require(Array.isArray(row)&&row.length===5&&code(row[0])&&!bs.has(row[0]),"INVALID_OR_DUPLICATE_BASICS");
  require(ds.has(row[0])&&ds.get(row[0])[2]!=="재외한국학교","UNMATCHED_OR_OVERSEAS_BASICS");
  require(row.slice(1).every(x=>x===null||(Number.isSafeInteger(x)&&x>=0)),"INVALID_VALUE");
  require(row[2]===null?(row[3]===null&&row[4]===null):((row[3]===null||row[3]<=row[2])&&(row[4]===null||row[4]<=row[2])),"INVALID_SUBSET");
  bs.set(row[0],row);
 }
 const region=new Map(),fields=columns.slice(1).map(id=>({id,observed:0,zero:0,missing:0}));
 for(const [id,d] of ds){
  if(!region.has(d[2]))region.set(d[2],{region:d[2],roster:0,matched:0,missing:0});
  const x=region.get(d[2]);x.roster++;const row=bs.get(id);if(row)x.matched++;else x.missing++;
  fields.forEach((f,i)=>{const v=row?.[i+1]??null;if(v===null)f.missing++;else{f.observed++;if(v===0)f.zero++;}});
 }
 return {schema:"beagu.official-school-basics-audit.v1",status:"snapshot-audit-only",roster:ds.size,matched:bs.size,missing:ds.size-bs.size,regions:[...region.values()].sort((a,b)=>a.region.localeCompare(b.region,"ko")),fields,sourceRefs:["D","B"],method:"전체 고유 학교 명부 분모 및 유효 필드 관측 학교 분자, 실제 0과 결측 구분; 원자료 직접 대조 아님"};
}
export function verifyCatalog(c){
 if(c?.schema!=="beagu.official-school-data-catalog.v1"||!Array.isArray(c.items)||c.items.length!==52||c.items.filter(x=>x.bulk).length!==35||new Set(c.items.map(x=>x.id)).size!==c.items.length)throw Error("CATALOG_INVALID");
 for(const x of c.items)if(!x.name||!x.use||!x.disclosureTiming||!["applicable","not-applicable","applicability-review"].includes(x.elementary)||!["partial","unacquired","not-applicable"].includes(x.availability)||x.rawRowsAcquired!==false||!x.sourceRefs?.length||x.sourceRefs.some(id=>!c.sources[id]||!["provider","url","dataset","version","method","limit"].every(k=>typeof c.sources[id][k]==="string"&&c.sources[id][k].trim())))throw Error("ITEM_SOURCE_INVALID");
 return true;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));verifyCatalog(read('docs/research/official-school-data-catalog-20261212.json'));console.log(JSON.stringify(auditOfficialSchoolBasics(read('data/public-compare-school-directory-v1.json'),read('data/public-school-basics-2026-v1.json')),null,2));}
