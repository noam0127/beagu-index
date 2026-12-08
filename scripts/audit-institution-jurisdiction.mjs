// #592: independent school jurisdiction crosscheck. Offline, read-only, no survey data.
// Input: complete raw NEIS schoolInfo JSON pages, in pIndex order, pSize <= 1000.
// No credential storage, network request, public output, or deployment in this tool.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';

const must=(ok,msg)=>{if(!ok)throw Error(msg)};
const norm=v=>typeof v==='string'?v.normalize('NFC').trim().replace(/\s+/g,''):'';
const center=v=>norm(v).replace(/\((?:마산센터|진해센터)\)$/,'');
const code=v=>typeof v==='string'&&/^[A-Z0-9]{7}$/.test(v);
const scopeNames={
 서울:['서울특별시','서울특별시교육청'],부산:['부산광역시','부산광역시교육청'],
 대구:['대구광역시','대구광역시교육청'],인천:['인천광역시','인천광역시교육청'],
 광주:['광주광역시','광주광역시교육청'],대전:['대전광역시','대전광역시교육청'],
 울산:['울산광역시','울산광역시교육청'],세종:['세종특별자치시','세종특별자치시교육청'],
 경기:['경기도','경기도교육청'],강원:['강원도','강원도교육청','강원특별자치도','강원특별자치도교육청'],
 충북:['충청북도','충청북도교육청'],충남:['충청남도','충청남도교육청'],
 전북:['전라북도','전라북도교육청','전북특별자치도','전북특별자치도교육청'],
 전남:['전라남도','전라남도교육청'],경북:['경상북도','경상북도교육청'],
 경남:['경상남도','경상남도교육청'],제주:['제주특별자치도','제주특별자치도교육청']
};
const combined=new Set(['전남광주통합특별시','전남광주통합특별시교육청']);
export function parseOfficialPages(pages,pageSize){
 must(Array.isArray(pages)&&pages.length>0&&Number.isInteger(pageSize)&&pageSize>0&&pageSize<=1000,'NEIS_PAGE_INPUT_INVALID');
 let expected=null;const all=[];
 for(const [i,p] of pages.entries()){
  const h=p?.schoolInfo?.[0]?.head,r=p?.schoolInfo?.[1]?.row;
  const n=h?.find?.(x=>Number.isSafeInteger(x.list_total_count))?.list_total_count;
  const result=h?.find?.(x=>x.RESULT)?.RESULT;
  must(Number.isSafeInteger(n)&&n>0&&result?.CODE==='INFO-000'&&Array.isArray(r),'NEIS_PAGE_INVALID '+(i+1));
  if(expected===null)expected=n;
  must(expected===n,'NEIS_TOTAL_CHANGED');
  must(r.length===Math.min(pageSize,expected-i*pageSize),'NEIS_PAGE_LENGTH_MISMATCH '+(i+1));
  all.push(...r);
 }
 must(all.length===expected&&pages.length===Math.ceil(expected/pageSize),'NEIS_INCOMPLETE_PAGES');
 const elementary=all.filter(r=>r.SCHUL_KND_SC_NM==='초등학교');
 const ids=new Set();
 for(const r of elementary){
  must(code(r.SD_SCHUL_CODE)&&!ids.has(r.SD_SCHUL_CODE),'NEIS_DUPLICATE_OR_INVALID_ELEMENTARY_CODE');
  must(norm(r.SCHUL_NM)&&norm(r.JU_ORG_NM)&&norm(r.FOND_SC_NM)&&norm(r.LCTN_SC_NM)&&norm(r.ATPT_OFCDC_SC_NM),'NEIS_REQUIRED_FIELD_MISSING');
  ids.add(r.SD_SCHUL_CODE);
 }
 must(elementary.length>0,'NEIS_NO_ELEMENTARY_SCHOOLS');
 return {total:expected,elementary};
}
export function audit(directory,registry,official){
 must(directory?.schema_version===2&&directory.source==='public.schools'&&directory.count===directory.rows?.length,'DIRECTORY_INVALID');
 must(registry?.schema==='beagu.office-name-crosscheck.v1'&&registry.count===registry.rows?.length,'REGISTRY_INVALID');
 must(Number.isSafeInteger(official?.total)&&Array.isArray(official.elementary),'OFFICIAL_INPUT_INVALID');
 const aliases=new Map(),seenDirectory=new Set(),officialIds=new Map();
 for(const r of registry.rows){
  const key=r.region+'|'+center(r.directoryName);
  must(!aliases.has(key)&&norm(r.referenceName),'REGISTRY_DUPLICATE_OR_INVALID');
  aliases.set(key,norm(r.referenceName));
 }
 for(const r of official.elementary){
  must(code(r.SD_SCHUL_CODE)&&!officialIds.has(r.SD_SCHUL_CODE)&&r.SCHUL_KND_SC_NM==='초등학교','OFFICIAL_DUPLICATE_OR_INVALID');
  officialIds.set(r.SD_SCHUL_CODE,r);
 }
 const results=[],names=new Map();
 for(const [id,name,region,office,type] of directory.rows){
  must(code(id)&&!seenDirectory.has(id)&&norm(name),'DIRECTORY_DUPLICATE_OR_INVALID');seenDirectory.add(id);
  if(region==='재외한국학교'){results.push({schoolCode:id,region,status:'overseas-separate-source-required'});continue}
  must(scopeNames[region]&&norm(office)&&norm(type),'DOMESTIC_DIRECTORY_INVALID');
  const nameKey=norm(name);names.set(nameKey,(names.get(nameKey)||0)+1);
  const r=officialIds.get(id);
  if(!r){results.push({schoolCode:id,region,status:'missing-official-code'});continue}
  const differences=[];
  if(norm(r.SCHUL_NM)!==norm(name))differences.push('school-name');
  if(norm(r.FOND_SC_NM)!==norm(type))differences.push('ownership');
  const loc=norm(r.LCTN_SC_NM),prov=norm(r.ATPT_OFCDC_SC_NM),org=norm(r.JU_ORG_NM),o=center(office);
  const regionalAliases=new Set(scopeNames[region]);
  // A merged education authority is not proof of legacy analysis region.
  const merged=(region==='광주'||region==='전남')&&(combined.has(loc)||combined.has(prov));
  const validRegion=regionalAliases.has(loc)&&(regionalAliases.has(prov)||(merged&&combined.has(prov)));
  if(!validRegion)differences.push(merged?'merged-region-review':'region');
  const reference=aliases.get(region+'|'+o);
  if(o.endsWith('교육지원청')&&!reference)differences.push('office-alias-unverified');
  if(org!==o&&(!reference||org!==reference))differences.push('office');
  results.push({schoolCode:id,region,status:differences.length?'review-required':'exact-code-and-fields-match',differences,expected:{schoolName:name,office,type},official:{schoolName:r.SCHUL_NM,office:r.JU_ORG_NM,type:r.FOND_SC_NM,location:r.LCTN_SC_NM,province:r.ATPT_OFCDC_SC_NM,loadDate:r.LOAD_DTM??null}});
 }
 const extra=official.elementary.filter(r=>!seenDirectory.has(r.SD_SCHUL_CODE)).map(r=>({schoolCode:r.SD_SCHUL_CODE,schoolName:r.SCHUL_NM,office:r.JU_ORG_NM}));
 const counts=Object.create(null);for(const r of results)counts[r.status]=(counts[r.status]||0)+1;
 const duplicateGroups=[...names.values()].filter(n=>n>1);
 return {schema:'beagu.external-school-jurisdiction-audit.v1',scope:'NEIS official administrative directory comparison; not legal-jurisdiction verification; overseas requires separate source',directoryRevision:directory.generated_at??null,officeRegistryAsOf:registry.asOf??null,officialAllSchoolRows:official.total,officialElementaryRows:official.elementary.length,directoryRows:directory.count,counts,duplicateDomesticSchoolNames:duplicateGroups.length,domesticSchoolsInDuplicateNameGroups:duplicateGroups.reduce((a,b)=>a+b,0),extraOfficialElementaryCount:extra.length,allDomesticMatched:results.every(r=>r.status==='exact-code-and-fields-match'||r.status==='overseas-separate-source-required')&&extra.length===0,results,extraOfficialElementary:extra};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const arg=n=>process.argv.includes(n)?process.argv[process.argv.indexOf(n)+1]:null;
 const raw=arg('--pages'),pageSize=Number(arg('--page-size')),out=arg('--out');
 must(raw&&out,'Usage: node scripts/audit-institution-jurisdiction.mjs --pages <complete official raw NEIS schoolInfo pages JSON array> --page-size <original pSize> --out <new audit JSON file outside site>');
 const root=path.resolve(arg('--root')||process.cwd());
 const target=path.resolve(out);
 must(!target.startsWith(root+path.sep)&&target!==root,'AUDIT_OUTPUT_OUTSIDE_REPOSITORY_REQUIRED');
 const rawBytes=fs.readFileSync(raw),official=parseOfficialPages(JSON.parse(rawBytes.toString('utf8')),pageSize);
 const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
 const result=audit(read('data/public-compare-school-directory-v1.json'),read('tests/fixtures/institution-office-name-crosscheck-20261208.json'),official);
 result.officialSource='https://open.neis.go.kr/hub/schoolInfo';
 result.rawPagesSha256=createHash('sha256').update(rawBytes).digest('hex');
 fs.writeFileSync(target,JSON.stringify(result,null,2)+'\n',{flag:'wx'});
 console.log(JSON.stringify({counts:result.counts,extraOfficialElementaryCount:result.extraOfficialElementaryCount,allDomesticMatched:result.allDomesticMatched,rawPagesSha256:result.rawPagesSha256}));
 if(!result.allDomesticMatched)process.exitCode=2;
}
