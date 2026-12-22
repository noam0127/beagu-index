// Development-only review. No merge, publication or roster edits.
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
export function auditBranchCampus(l,g,d){
 const ok=(v,m)=>{if(!v)throw Error(m)};
 ok(l.schema==="beagu.branch-campus-review.v1"&&l.status==="development-only-hold","schema");
 const target=new Map(g.rows.filter(x=>/분교장|캠퍼스/.test(x.schoolName)).map(x=>[x.schoolCode,x]));
 const names=new Map(d.rows.map(x=>[x[0],x]));
 ok(names.size===d.rows.length&&Array.isArray(l.rows)&&l.rows.length===target.size,"roster");
 const seen=new Set();let reviewed=0,conflicts=0,paused=0,candidate=0;
 for(const x of l.rows){const y=target.get(x.schoolCode);
 ok(y&&!seen.has(x.schoolCode)&&x.schoolName===y.schoolName&&x.region===y.region&&x.office===y.office,"identity");seen.add(x.schoolCode);
 const prefix=y.schoolName.match(/^(.+?초등학교)/)?.[1];const expected=d.rows.filter(z=>z[1]===prefix&&z[2]===y.region&&z[3]===y.office&&z[0]!==y.schoolCode).map(z=>z[0]);
 ok(JSON.stringify(x.parentNameCandidates)===JSON.stringify(expected),"candidate mismatch");
 if(expected.length===1)candidate++;
 ok(x.verifiedParentCode===null&&x.identityVerified===false&&x.scopeVerified===false&&x.reportEligible===false&&x.aggregation==="withheld"&&x.observation===null,"unsafe promotion");
 if(x.review!==null){const v=x.review;ok(["휴교 표시","지원 명단 표기","소속 표기 불일치"].includes(v.status)&&Array.isArray(v.refs)&&v.refs.length>0&&typeof v.note==="string"&&v.note.trim(),"review");
 for(const id of v.refs){const s=l.sources[id];ok(s&&["provider","url","dataset","version","method","limit"].every(k=>typeof s[k]==="string"&&s[k].trim())&&/^https:\/\//.test(s.url),"source");}
 reviewed++;if(v.status==="소속 표기 불일치")conflicts++;if(v.status==="휴교 표시")paused++;
 }
 }
 return {total:seen.size,uniqueNameCandidates:candidate,reviewed,conflicts,pausedLabels:paused,confirmedParents:0,merged:0,reportEligible:0};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));console.log(JSON.stringify(auditBranchCampus(read('docs/research/official-branch-campus-review-20261212.json'),read('docs/research/official-snapshot-gap-review-20261212.json'),read('data/public-compare-school-directory-v1.json')),null,2));}
