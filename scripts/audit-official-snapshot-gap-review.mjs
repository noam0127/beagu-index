// Development only: no report publication or change to school roster.
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
export function verifyGapReview(ledger,d,b){
 const ok=(v,m)=>{if(!v)throw Error(m)};
 ok(ledger.schema==="beagu.official-snapshot-gap-review.v1"&&ledger.status==="development-only-hold"&&Array.isArray(ledger.rows),"schema");
 const base=new Set(b.rows.map(x=>x[0])),all=new Map(d.rows.map(x=>[x[0],x]));
 const missing=new Map(d.rows.filter(x=>x[2]!=="재외한국학교"&&!base.has(x[0])).map(x=>[x[0],x]));
 ok(all.size===d.rows.length&&base.size===b.rows.length&&ledger.rows.length===missing.size,"roster");
 const seen=new Set(), counts={reviewed:0,pending:0,closure:0,opening:0,context:0};
 for(const x of ledger.rows){
  const y=missing.get(x.schoolCode);
  ok(y&&!seen.has(x.schoolCode)&&x.schoolName===y[1]&&x.region===y[2]&&x.office===y[3],"identity");seen.add(x.schoolCode);
  ok(x.snapshotStatus==="unlinked"&&x.schoolIdentityVerified===false&&x.missingReasonConfirmed===false&&x.reportEligible===false&&x.observation===null,"overclaim");
  if(x.review===null){counts.pending++;continue;}
  const v=x.review;
  ok(["closure-candidate","new-opening-candidate","new-school-context-candidate"].includes(v.kind)&&v.eventYear===2026&&typeof v.note==="string"&&v.note.trim()&&Array.isArray(v.refs)&&v.refs.length>0,"review");
  ok(v.kind==="new-opening-candidate"?typeof v.eventDate==="string"&&/^2026-\d{2}-\d{2}$/.test(v.eventDate)&&!Number.isNaN(Date.parse(v.eventDate))&&new Date(v.eventDate).toISOString().slice(0,10)===v.eventDate:v.eventDate===null,"date");
  for(const id of v.refs){const s=ledger.sources[id];ok(s&&["provider","url","dataset","version","method","limit"].every(k=>typeof s[k]==="string"&&s[k].trim())&&/^https:\/\//.test(s.url),"source");}
  counts.reviewed++;counts[v.kind==="closure-candidate"?"closure":v.kind==="new-opening-candidate"?"opening":"context"]++;
 }
 return {total:missing.size,...counts,confirmedReasons:0,reportEligible:0,rosterUnchanged:true};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));console.log(JSON.stringify(verifyGapReview(read('docs/research/official-snapshot-gap-review-20261212.json'),read('data/public-compare-school-directory-v1.json'),read('data/public-school-basics-2026-v1.json')),null,2));}
