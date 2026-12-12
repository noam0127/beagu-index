// Development-only: public metadata and approved aggregate observation comparison; no network.
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
export function verifyOfficialCrosswalk(c,base){
 const must=(v,m)=>{if(!v)throw Error(m)};
 must(c?.schema==="beagu.official-disclosure-crosswalk.v1"&&Array.isArray(c.rows)&&Array.isArray(base?.items),"CROSSWALK_SCHEMA");
 const years=[2023,2024,2025,2026],codes=new Set(),ids=new Set();
 const expected=new Map(base.items.filter(x=>x.id!=="SI-BASE").map(x=>[x.id,x]));
 for(const x of c.rows){
  must(typeof x.officialCode==="string"&&/^\d{1,2}-[가-힣](-[1-9]\d*)?$/.test(x.officialCode)&&!codes.has(x.officialCode)&&!ids.has(x.id),"DUPLICATE_OR_INVALID_CODE");
  codes.add(x.officialCode);ids.add(x.id);
  must(Array.isArray(x.years)&&x.years.length&&new Set(x.years).size===x.years.length&&x.years.every(y=>years.includes(y)),"YEAR_INVALID");
  must(x.definitionStatus==="unverified"&&x.yearlyOriginalsAcquired===false&&x.years.every(y=>x.sourceRefs?.includes("SI"+y))&&x.sourceRefs.every(id=>c.sources[id]),"PROVENANCE_OR_OVERCLAIM");
  if(x.years.includes(2026)){
   const item=expected.get(x.id);must(item&&item.name===x.shortLabel&&item.bulk===x.bulkListedNow,"CATALOG_MISMATCH");expected.delete(x.id);
  }
 }
 must(expected.size===0&&c.schoolBase?.officialCode===null&&c.schoolBase?.bulkListedNow===true,"CATALOG_INCOMPLETE");
 for(const y of years)must(c.rows.filter(x=>x.years.includes(y)).length===(y===2023?53:51),"YEAR_ITEM_COUNT");
 must(c.rows.filter(x=>x.bulkListedNow&&x.years.includes(2026)).length+1===35,"BULK_COUNT");
 must(c.rows.find(x=>x.officialCode==="4-가")?.labelByYear?.["2023"]!==c.rows.find(x=>x.officialCode==="4-가")?.labelByYear?.["2026"],"LABEL_CHANGE_MISSING");
 return {yearCounts:Object.fromEntries(years.map(y=>[y,c.rows.filter(x=>x.years.includes(y)).length])),bulkListedNow:35,definitionVerified:0,schoolBaseSeparate:true};
}
export function checkOfficialTrend(c,code,observations,review){
 const hold=reason=>({status:"withheld",reason,change:null,unit:null});
 const item=c?.rows?.find(x=>x.officialCode===code);
 const nonblank=x=>typeof x==="string"&&x.trim().length>0;
 const approved=x=>x?.approval==="public-approved"&&x.withdrawn===false&&x.publicationSafe===true&&x.independentReview===true;
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&!Number.isNaN(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 if(!item||!Array.isArray(observations)||observations.length!==2||!approved(review)||review.definitionEquivalent!==true||review.schoolIdentityVerified!==true||review.periodComparable!==true||review.applicabilityVerified!==true||!nonblank(review.sourceRef)||!nonblank(review.sourceVersion))return hold("review-unverified");
 const [a,b]=observations;
 const keys=["schoolCode","region","definitionId","unit","basis","denominatorDefinition","sourceRef","sourceVersion","indicatorId"];
 const valid=x=>approved(x)&&x.officialCode===code&&item.years.includes(x.year)&&keys.every(k=>nonblank(x[k]))&&/^[A-Z0-9]{7}$/.test(x.schoolCode)&&x.region!=="재외한국학교"&&x.level==="elementary"&&x.applicable===true&&date(x.referenceDate)&&x.referenceDate.startsWith(String(x.year)+"-")&&Number.isSafeInteger(x.value)&&x.value>=0;
 if(!valid(a)||!valid(b))return hold("invalid-missing-or-unapproved-observation");
 if(a.year>=b.year||a.referenceDate>=b.referenceDate||["schoolCode","region","definitionId","unit","basis","denominatorDefinition","indicatorId"].some(k=>a[k]!==b[k])||review.fromYear!==a.year||review.toYear!==b.year||review.officialCode!==code||review.schoolCode!==a.schoolCode||review.fromDefinitionId!==a.definitionId||review.toDefinitionId!==b.definitionId||review.fromSourceVersion!==a.sourceVersion||review.toSourceVersion!==b.sourceVersion)return hold("identity-or-definition-mismatch");
 return {status:"descriptive-change-only",reason:null,change:b.value-a.value,unit:a.unit,causalEffect:null};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));console.log(JSON.stringify(verifyOfficialCrosswalk(read('docs/research/official-disclosure-crosswalk-2023-2026.json'),read('docs/research/official-school-data-catalog-20261212.json')),null,2));}
